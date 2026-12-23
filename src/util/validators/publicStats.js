import { NOT_AN_OBJECT } from "@/util/suggestionJudgment";
import { TAXONOMY_CATEGORIES } from "@/util/taxonomy";

/**
 * What the landing page's figures count as an obstruction: a box answered Yes, the
 * model's or the contributor's own. Both figures use this one rule.
 */

/** The rule as a MongoDB expression over one box, `$$b` */
export const OBSTRUCTION_COND = Object.freeze({
  $and: [{ $eq: ["$$b.obstructs", true] }, { $ne: ["$$b.comment", NOT_AN_OBJECT] }],
});

/** One annotation's obstructions: its suggestions and drawn boxes answered Yes */
export const ANNOTATION_OBSTRUCTIONS = Object.freeze({
  $filter: {
    input: { $concatArrays: [{ $ifNull: ["$selectedObjectsID", []] }, { $ifNull: ["$newObjects", []] }] },
    as: "b",
    cond: OBSTRUCTION_COND,
  },
});

/**
 * The five most common obstructions among the annotations `filter` matches. Only the 18
 * categories, since a typed label could put anyone's text on the public page.
 */
export function commonObstructionsPipeline(filter) {
  return [
    { $match: filter },
    { $project: { boxes: ANNOTATION_OBSTRUCTIONS } },
    { $unwind: "$boxes" },
    { $match: { "boxes.comment": { $in: TAXONOMY_CATEGORIES } } },
    { $group: { _id: "$boxes.comment", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 },
  ];
}

/** Obstructions per annotated image, on average, and in all */
export function obstructionsPerImagePipeline(filter) {
  return [
    { $match: filter },
    { $project: { n: { $size: ANNOTATION_OBSTRUCTIONS } } },
    { $group: { _id: null, avg: { $avg: "$n" }, total: { $sum: "$n" } } },
  ];
}
