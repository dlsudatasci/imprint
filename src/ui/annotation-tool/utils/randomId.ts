/**
 * The id for a new box. Random, since /api/annotationGet matches saved edits by id and
 * a repeat would overwrite the wrong box. Characters that look alike are left out,
 * since people read these ids in the exported data.
 */
export default (len = 6) => {
  const chars = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
  const maxPos = chars.length;
  let id = "";
  for (let i = 0; i < len; i++) {
    id += chars.charAt(Math.floor(Math.random() * maxPos));
  }
  return id;
};
