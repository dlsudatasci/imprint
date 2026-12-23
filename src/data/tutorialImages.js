/**
 * Static tutorial images and their pre-drawn annotation boxes.
 *
 * These never change — everyone practises on the same images so the
 * walkthrough is predictable and reproducible. Annotators use all three.
 * Contributors use the first only from S30 (14 Nov 2026), their one-photo
 * tutorial, and the landing page's previews use it too. The images live in
 * public/images/tutorial/ and are served as regular static files (no database
 * round-trip, no randomness).
 *
 * Image IDs use the "TUTORIAL-" prefix so they can be trivially excluded from
 * production queries if they ever end up in the Image collection.
 *
 * Bounding-box coordinates are in the image's own pixel space, not the 960 × 600
 * canvas: the annotation tool fits the image into the canvas and maps clicks back
 * to image pixels. Each box starts as a dashed-yellow model suggestion that the
 * user must accept or reject during the walkthrough.
 *
 * Edited 29 Sep 2026: labels converted to the taxonomy's underscore form
 * ("lamp post" -> "lamp_post") and the cracked pavement box removed, since
 * Section 4.2.1 excludes surface features from the taxonomy.
 * Edited 15 Oct 2026: the first image's Utility Post suggestion removed, so it
 * has four (Lamp Post, Tree, Car, Motorcycle), for a shorter walkthrough and
 * the landing page's preview of the task, which plays this image (Rans).
 * Edited 16 Oct 2026: each image says it is an ATLAS-3 frame (`source`), so the
 * tutorial shows the same photo credit as a session (PhotoCredit). The three
 * frames are the ATLAS-3 frames excluded from the corpus
 * (pipeline_methodology.md §7h and Section 8), 640 by 360, Las Piñas.
 * Edited 6 Nov 2026 (S3): the first image's Tree carries `proposedObstructs:
 * true`, so the practice and the landing previews show the model's hint on
 * Question 2. The other
 * two images have no obstruction, and a proposal that something does not
 * obstruct shows no hint, so they carry none.
 * Source MongoDB IDs saved in: tutorial-image-ids.txt
 */

const TUTORIAL_IMAGES = [
  {
    "_id": "TUTORIAL-001",
    "imageID": "TUTORIAL-001",
    "url": "/images/tutorial/tutorial-1.jpg",
    "city": "laspinas",
    "modelVersion": "tutorial-v1",
    "source": "atlas3",
    "isReference": false,
    "annotationList": [
      {
        "id": "tut1-box1",
        "comment": "lamp_post",
        "mark": {
          "x": 112,
          "y": 15,
          "width": 69,
          "height": 145,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut1-box2",
        "comment": "tree",
        "mark": {
          "x": 471,
          "y": 71,
          "width": 60,
          "height": 159,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false,
        // The practice's one model proposal (S3, 6 Nov 2026), so the hint
        // on Question 2 is met once before a session. A made-up example, not a
        // classifier's output, so no probability. The landing previews play
        // this photo and show the hint too (freshBoxes).
        "proposedObstructs": true
      },
      {
        "id": "tut1-box3",
        "comment": "car",
        "mark": {
          "x": 330,
          "y": 173,
          "width": 72,
          "height": 64,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut1-box4",
        "comment": "motorcycle",
        "mark": {
          "x": 206,
          "y": 176,
          "width": 25,
          "height": 35,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      }
    ]
  },
  {
    "_id": "TUTORIAL-002",
    "imageID": "TUTORIAL-002",
    "url": "/images/tutorial/tutorial-2.jpg",
    "city": "laspinas",
    "modelVersion": "tutorial-v1",
    "source": "atlas3",
    "isReference": false,
    "annotationList": [
      {
        "id": "tut2-box1",
        "comment": "lamp_post",
        "mark": {
          "x": 275,
          "y": 125,
          "width": 26,
          "height": 88,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut2-box2",
        "comment": "tree",
        "mark": {
          "x": 178,
          "y": 10,
          "width": 101,
          "height": 184,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut2-box3",
        "comment": "car",
        "mark": {
          "x": 476,
          "y": 156,
          "width": 152,
          "height": 108,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      }
    ]
  },
  {
    "_id": "TUTORIAL-003",
    "imageID": "TUTORIAL-003",
    "url": "/images/tutorial/tutorial-3.jpg",
    "city": "laspinas",
    "modelVersion": "tutorial-v1",
    "source": "atlas3",
    "isReference": false,
    "annotationList": [
      {
        "id": "tut3-box1",
        "comment": "utility_post",
        "mark": {
          "x": 556,
          "y": 0,
          "width": 47,
          "height": 158,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut3-box2",
        "comment": "street_sign",
        "mark": {
          "x": 348,
          "y": 3,
          "width": 49,
          "height": 129,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut3-box3",
        "comment": "motorcycle",
        "mark": {
          "x": 130,
          "y": 92,
          "width": 79,
          "height": 89,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      },
      {
        "id": "tut3-box4",
        "comment": "car",
        "mark": {
          "x": 56,
          "y": 73,
          "width": 82,
          "height": 75,
          "type": "RECT"
        },
        "selected": false,
        "editable": false,
        "isRejected": false
      }
    ]
  }
];

export default TUTORIAL_IMAGES;
