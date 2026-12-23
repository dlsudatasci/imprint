import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { validateImageRecord } from "./validators/imageImport.mjs";
import { canServeImage } from "./validators/annotationGet";
import { requiresSidewalkMask } from "./validators/sidewalkMask";
import { needsEmailVerification } from "./validators/emailVerification.mjs";
import { sampleImages, sampleUsers } from "./sampleData.mjs";

describe("the sample photos", () => {
  const images = sampleImages();

  it("pass the import's checks, apart from what the import and the roles set later", () => {
    for (const image of images) {
      // The model's hint is added after the import too (update-predictions.mjs)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
      const annotationList = image.annotationList.map(({ proposedObstructs, ...box }) => box);
      expect(validateImageRecord({ ...image, annotationList, url: null, isReference: false, poolStatus: "unserved" })).toEqual([]);
      expect(existsSync(`${process.cwd()}/public${image.url}`)).toBe(true);
    }
    expect(new Set(images.map((i) => i.imageID)).size).toBe(images.length);
  });

  it("give each role three different photos, one of them a reference image", () => {
    for (const isAnnotator of [false, true]) {
      const seen = images.filter((image) => canServeImage(image, isAnnotator));
      expect(new Set(seen.map((i) => i.url)).size).toBe(3);
      expect(seen).toHaveLength(3);
      expect(seen.filter((i) => i.isReference)).toHaveLength(1);
    }
  });

  it("let an annotator try the sidewalk step", () => {
    expect(images.some((image) => canServeImage(image, true) && requiresSidewalkMask(image))).toBe(true);
  });
});

describe("the sample accounts", () => {
  it("are one of each role, ready to annotate, with the hash and never the password", () => {
    const users = sampleUsers("HASH");
    expect(users.map((u) => u.role)).toEqual(["user", "annotator", "admin"]);
    for (const user of users) {
      expect(needsEmailVerification(user)).toBe(false);
      expect(user.hashedPassword).toBe("HASH");
      expect(user).not.toHaveProperty("password");
    }
  });
});
