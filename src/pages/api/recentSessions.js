import { connectToDatabase } from "@/util/mongodb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth/[...nextauth]";
import { ObjectId } from "mongodb";
import { countObstructions, pageParams, sessionPlaces, SESSION_THUMBNAILS } from "@/util/validators/recentSessions";
import { sceneAnswersOf } from "@/util/validators/sceneScale.mjs";

/** What countObstructions, sceneAnswersOf and the city names read from an annotation */
const ANNOTATION_FIELDS = {
  imageID: 1,
  city: 1,
  "sceneLevel.overallAccessibility": 1,
  sceneScale: 1,
  "selectedObjectsID.obstructs": 1,
  "selectedObjectsID.comment": 1,
  "newObjects.obstructs": 1,
  "newObjects.comment": 1,
};

/** A photo's address, under the names it has been stored with */
const IMAGE_FIELDS = { imageID: 1, url: 1, imageUrl: 1, src: 1 };

/**
 * The photos with these ids, keyed by both their _id and their imageID as
 * text. Sessions have stored photos as ObjectIds, as ObjectId strings and
 * (completedImageIDs, today) as the numeric Image.imageID, so all three have
 * to be found.
 */
async function imagesById(db, ids) {
  if (ids.length === 0) return new Map();
  const objectIds = ids.filter((id) => typeof id === "string" && ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const images = await db
    .collection("Image")
    .find({ $or: [{ _id: { $in: [...ids, ...objectIds] } }, { imageID: { $in: ids } }] }, { projection: IMAGE_FIELDS })
    .toArray();
  const byId = new Map();
  for (const img of images) {
    byId.set(String(img.imageID), img);
    byId.set(String(img._id), img);
  }
  return byId;
}

/** The first few photos' addresses, in the session's order. A photo no longer there is left out. */
function thumbnails(ids, images) {
  return ids
    .map((id) => images.get(String(id)))
    .filter(Boolean)
    .slice(0, SESSION_THUMBNAILS)
    .map((img) => img.url || img.imageUrl || img.src || "");
}

/**
 * GET|POST /api/recentSessions — the session history shown on the dashboard.
 *
 * Returns finished sessions a page at a time: `?offset=0&limit=5` by default,
 * the five most recent, and `hasMore` when there are older ones, for the
 * dashboard's Show more. Any active session comes first on the first page only,
 * flagged, so the dashboard can offer Resume within the same list, and is not
 * one of the five. Each session sends every photo's obstruction count in order,
 * the cities it was in by name, and five thumbnails.
 *
 * Sessions where nothing was completed are excluded, so opening a batch and
 * leaving immediately doesn't produce an empty row.
 *
 * The annotations and the photos of every session on the page are read
 * together, one query each, with only the fields used here.
 *
 * Annotators get their sessions too. Their rows have no accessibility
 * average, since annotators answer no scene-level questions (see below).
 */
export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ message: `Method ${req.method} Not Allowed` });
  }

  const session = await getServerSession(req, res, authOptions);

  if (!session || !session.user?._id) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const { db } = await connectToDatabase();
    const userId = session.user._id;
    const { offset, limit } = pageParams(req.query);

    // 1. The user's finished sessions, newest first: this page, and one more to
    // know whether there are older ones. The active session comes with the
    // first page only, so Show more never repeats it.
    const [found, activeSession] = await Promise.all([
      db
        .collection("sessions")
        .find({
          userId: userId,
          status: { $in: ["completed", "abandoned"] },
          "completedImageIDs.0": { $exists: true },
        })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit + 1)
        .toArray(),
      offset === 0 ? db.collection("sessions").findOne({ userId: userId, status: "active" }) : null,
    ]);
    const hasMore = found.length > limit;
    const sessions = found.slice(0, limit).filter((s) => s.completedImageIDs?.length > 0);

    // 2. Every session's annotations and photos, in one read each
    const completedIDs = sessions.flatMap((s) => s.completedImageIDs);
    const [annotations, images] = await Promise.all([
      completedIDs.length === 0
        ? []
        : db
          .collection("annotations")
          .find({ userId: userId, imageID: { $in: completedIDs } }, { projection: ANNOTATION_FIELDS })
          .toArray(),
      imagesById(db, [...completedIDs, ...(activeSession?.imageIDs || [])]),
    ]);
    const annotationByImage = new Map(annotations.map((ann) => [String(ann.imageID), ann]));

    // 3. Each session's row
    const recentSessions = sessions.map((s) => {
      let totalScore = 0;
      let validScores = 0;
      // Obstructions per image, in the order they were annotated, so the chart
      // reads left to right as the session went
      const chartData = [];
      // Photos per city, so the cities are named most photos first
      const photosByCity = new Map();

      for (const id of s.completedImageIDs) {
        const ann = annotationByImage.get(String(id));
        // Only boxes answered Yes count
        chartData.push(countObstructions(ann));
        if (!ann) continue;

        // On the scale where higher is better, 5 Unobstructed, rows answered
        // before 22 Oct 2026 turned round (validators/sceneScale.mjs). The
        // fields before sceneLevel (sceneRatings, the 1 to 10 slider's
        // accessibilityRating) are left out: no one knows which way they ran,
        // and the public figure never counted them.
        const rating = sceneAnswersOf(ann)?.overallAccessibility;
        if (rating !== undefined && rating !== null) {
          totalScore += Number(rating);
          validScores++;
        }
        if (ann.city) {
          photosByCity.set(ann.city, (photosByCity.get(ann.city) || 0) + 1);
        }
      }

      // A batch tops up from other cities when the user's own run dry, so a
      // session can legitimately span several. They are named, most photos
      // first ("Makati, San Juan and 2 more"). null when no annotation names
      // a city, and the row then shows the date alone.
      const places = sessionPlaces(photosByCity);

      return {
        id: s._id,
        date: s.completedAt || s.abandonedAt || s.createdAt,
        location: places.label,
        cities: places.names,
        totalImages: s.completedImageIDs.length,
        imageUrls: thumbnails(s.completedImageIDs, images),
        chartData,
        // null when nothing in the session has an accessibility answer, as for
        // annotators, who answer no scene-level questions. The dashboard hides
        // the score then instead of showing "-".
        averageScore: validScores > 0 ? (totalScore / validScores).toFixed(1) : null,
      };
    });

    if (activeSession) {
      const activeImageIDs = activeSession.imageIDs || [];
      const sentCount = (activeSession.completedImageIDs || []).length;
      const totalImages = activeSession.totalCount || activeImageIDs.length;

      recentSessions.unshift({
        id: activeSession._id,
        isActive: true,
        date: activeSession.createdAt,
        location: null,
        cities: [],
        totalImages,
        currentCount: activeSession.currentCount || Math.min(sentCount + 1, totalImages),
        imageUrls: thumbnails(activeImageIDs, images),
        chartData: [],
        averageScore: 0,
      });
    }

    return res.status(200).json({ sessions: recentSessions, hasMore });
  } catch (error) {
    console.error("Failed to fetch recent sessions:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}
