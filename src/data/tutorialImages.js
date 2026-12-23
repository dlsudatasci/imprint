/**
 * The tutorial's photos and their boxes, the same for everyone. Annotators use
 * all three. Contributors and the landing page's previews use the first.
 *
 * - The "TUTORIAL-" prefix keeps these ids out of production queries.
 * - Box coordinates are in the photo's own pixels, not the canvas's.
 * - Labels are in the taxonomy's underscore form ("lamp_post").
 * - The photos are not among the study's images. `source` gives them the same
 *   credit line as a session's photos (PhotoCredit).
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
        // Made up, so that the hint on Question 2 is met once before a
        // session. No probability, since no classifier gave it.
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
