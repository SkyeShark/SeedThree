// Whose wood a log, a stump or a dead trunk can be (mushroom-bed.js): the bark of a tree in the library, how wide its picture is laid on so thin a trunk (m), and how deep that tree's girth goes in and out.
export const WOODS = [
  ['American Beech', 'american_beech', 0.6, 0.35], ['White Oak', 'white_oak', 0.55, 1], ['Northern Red Oak', 'northern_red_oak', 0.64, 0.8], ['Red Maple', 'red_maple', 0.6, 0.8],
  ['Black Cherry', 'black_cherry', 0.52, 0.7], ['Tulip Poplar', 'tulip_poplar', 0.52, 0.8], ['Sweetgum', 'sweetgum', 0.52, 0.9], ['American Sycamore', 'american_sycamore', 0.8, 0.35],
  ['Black Walnut', 'black_walnut', 0.6, 1], ['Paper Birch', 'paper_birch', 0.6, 0.3], ['Quaking Aspen', 'quaking_aspen', 0.5, 0.3], ['Weeping Willow', 'weeping_willow', 0.66, 1],
  ['Apple', 'apple_bark', 0.44, 0.7], ['Ponderosa Pine', 'pine', 0.75, 0.7], ['Loblolly Pine', 'loblolly', 0.6, 0.7], ['Douglas Fir', 'douglas_fir', 0.6, 1],
].map(([name, bark, tile, ribs]) => ({ name, bark: `${bark}_albedo.png`, tile, ribs }));
