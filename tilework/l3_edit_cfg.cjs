const {edit}=require('./l3_edit_helper.cjs');
edit('src/config.ts', [
[`      /** true = the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
      drainOnSeat: true,
    },
`,
`      /** true = the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
      drainOnSeat: true,
    },
    /** Layer 3 (Luke, Dec 17): once the yellow orb is seated and the water has drained to Layer 3, the Layer 3 pink zone becomes
     *  a green bowl and a green orb with a green beacon appears on a dry Layer 3 tile. The green orb seated in the green bowl
     *  hides its beacon. drainOnSeat true: it also drains the water a 3rd time (Layer 3 -> Layer 4 water, never below y = 0). */
    layer3: {
      enabled: true,
      color: [0.0, 0.901961, 0.356863] as number[], // neon green #00E65B
      beaconColor: [0.0, 0.901961, 0.356863] as number[], // neon green #00E65B
      greenTileSrc: 'assets/models/pinkzone/pinkzone-tile-green.glb',
      /** true = the green orb seated in the green bowl drains the water a 3rd time (Layer 3 -> Layer 4 water). */
      drainOnSeat: true,
    },
`],
]);
edit('src/client/water.ts', [
[`/** Ask for drain stage 0 (Layer 1 water), 1 (magenta orb seated: down drainLevels) or 2 (magenta + yellow seated: down
 *  2 x drainLevels). The water never goes below y = 0. Safe to call every frame. */`,
 `/** Ask for drain stage 0 (Layer 1 water), 1 (magenta orb seated: down drainLevels), 2 (magenta + yellow seated: down
 *  2 x drainLevels) or 3 (magenta + yellow + green seated: down 3 x drainLevels, Layer 4 water). The water never goes below
 *  y = 0. Safe to call every frame. */`],
[`const st = Math.max(0, Math.min(2, Math.round(stage)))`, `const st = Math.max(0, Math.min(3, Math.round(stage)))`],
]);

