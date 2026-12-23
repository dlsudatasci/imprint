/** A request's body as an object: {} when it is empty, null or not an object. */
export function requestBody(req) {
  return req.body && typeof req.body === "object" ? req.body : {};
}
