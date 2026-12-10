// Згенеровано scripts/build-sprites.py — не редагувати вручну.
import type { CharId } from './characters';

export interface Rig {
  w: number;
  h: number;
  feet: [number, number];
  pivot: [number, number];
  wind: number;
  release: number;
  hand: [number, number];
  spawn: [number, number] | null;
  hasArm: boolean;
  hasItem: boolean;
  itemC: [number, number] | null;
  legs: { hip: number; back: [number, number]; front: [number, number] } | null;
}

export const RIGS: Record<CharId, Rig> = {
  "sanych": {
    "w": 343,
    "h": 494,
    "feet": [
      188.0,
      492
    ],
    "pivot": [
      278,
      263
    ],
    "wind": -0.45,
    "release": 0.5,
    "hand": [
      278,
      213
    ],
    "spawn": [
      320,
      267
    ],
    "hasArm": true,
    "hasItem": false,
    "itemC": null,
    "legs": null
  },
  "lysyi": {
    "w": 195,
    "h": 521,
    "feet": [
      69.5,
      519
    ],
    "pivot": [
      113,
      300
    ],
    "wind": -1.1,
    "release": 0.9,
    "hand": [
      163,
      230
    ],
    "spawn": null,
    "hasArm": true,
    "hasItem": false,
    "itemC": null,
    "legs": {
      "hip": 422,
      "back": [
        42,
        422
      ],
      "front": [
        98,
        422
      ]
    }
  },
  "kopach": {
    "w": 250,
    "h": 499,
    "feet": [
      78.0,
      497
    ],
    "pivot": [
      65,
      253
    ],
    "wind": -1.0,
    "release": 0.8,
    "hand": [
      131,
      263
    ],
    "spawn": null,
    "hasArm": true,
    "hasItem": true,
    "itemC": [
      62.6,
      106.0
    ],
    "legs": {
      "hip": 386,
      "back": [
        90,
        386
      ],
      "front": [
        146,
        386
      ]
    }
  },
  "dykyi": {
    "w": 265,
    "h": 509,
    "feet": [
      105.0,
      507
    ],
    "pivot": [
      74,
      214
    ],
    "wind": 0.9,
    "release": -1.3,
    "hand": [
      111,
      310
    ],
    "spawn": null,
    "hasArm": true,
    "hasItem": true,
    "itemC": [
      120.6,
      301.5
    ],
    "legs": {
      "hip": 406,
      "back": [
        96,
        406
      ],
      "front": [
        152,
        406
      ]
    }
  }
};
