// Species registry. Add presets here and they appear in the UI dropdown.
import { guestDials } from './guests.js';
import { whiteOak } from './white-oak.js';
import { northernRedOak } from './northern-red-oak.js';
import { redMaple } from './red-maple.js';
import { silverMaple } from './silver-maple.js';
import { norwayMaple } from './norway-maple.js';
import { sycamoreMaple } from './sycamore-maple.js';
import { smallLeavedLime } from './small-leaved-lime.js';
import { commonLime } from './common-lime.js';
import { englishOak } from './english-oak.js';
import { horseChestnut } from './horse-chestnut.js';
import { londonPlane } from './london-plane.js';
import { europeanAsh } from './european-ash.js';
import { walnut } from './walnut.js';
import { tulipPoplar } from './tulip-poplar.js';
import { sweetgum } from './sweetgum.js';
import { americanBeech } from './american-beech.js';
import { commonHornbeam } from './common-hornbeam.js';
import { joshuaTree } from './joshua-tree.js';
import { saguaro } from './saguaro.js';
import { organPipeCactus } from './organ-pipe-cactus.js';
import { soaptreeYucca } from './soaptree-yucca.js';
import { mojaveYucca } from './mojave-yucca.js';
import { centuryPlant } from './agave.js';
import { bristleconePine } from './bristlecone-pine.js';
import { ocotillo } from './ocotillo.js';
import { pine } from './pine.js';
import { loblolly } from './loblolly.js';
import { douglasFir } from './douglas-fir.js';
import { easternRedCedar } from './eastern-red-cedar.js';
import { apple } from './apple.js';
import { cherry } from './cherry.js';
import { blackCherry } from './black-cherry.js';
import { blackLocust } from './black-locust.js';
import { shagbarkHickory } from './shagbark-hickory.js';
import { commonJuniper } from './common-juniper.js';
import { bilberry } from './bilberry.js';
import { raspberry } from './raspberry.js';
import { paperBirch } from './paper-birch.js';
import { quakingAspen } from './quaking-aspen.js';
import { americanSycamore } from './american-sycamore.js';
import { floweringDogwood } from './flowering-dogwood.js';
import { easternRedbud } from './eastern-redbud.js';
import { pawpaw } from './pawpaw.js';
import { sassafras } from './sassafras.js';
import { weepingWillow } from './weeping-willow.js';
import { creosote } from './creosote.js';
import { blackbrush } from './blackbrush.js';
import { sagebrush } from './sagebrush.js';
import { datePalm } from './date-palm.js';
import { coconutPalm } from './coconut-palm.js';
import { canaryIslandDatePalm } from './canary-island-date-palm.js';
import { royalPalm } from './royal-palm.js';
import { queenPalm } from './queen-palm.js';
import { mexicanFanPalm } from './mexican-fan-palm.js';
import { californiaFanPalm } from './california-fan-palm.js';
import { cabbagePalmetto } from './cabbage-palmetto.js';
import { windmillPalm } from './windmill-palm.js';
import { pomegranate } from './pomegranate.js';
import { fig } from './fig.js';
import { olive } from './olive.js';
import { tamarisk } from './tamarisk.js';
import { spicebush } from './spicebush.js';
import { hydrangea } from './hydrangea.js';
import { rhododendron } from './rhododendron.js';
import { lilac } from './lilac.js';
import { rose } from './rose.js';
import { boxwood } from './boxwood.js';
import { wildHydrangea } from './wild-hydrangea.js';
import { multifloraRose } from './multiflora-rose.js';
import { wineberry } from './wineberry.js';
import { christmasFern } from './christmas-fern.js';
import { newYorkFern } from './new-york-fern.js';
import { sensitiveFern } from './sensitive-fern.js';
import { hayScentedFern } from './hay-scented-fern.js';
import { maidenhairFern } from './maidenhair-fern.js';
import { mayapple } from './mayapple.js';
import { commonMilkweed } from './common-milkweed.js';
import { jackInThePulpit } from './jack-in-the-pulpit.js';
import { pokeweed } from './pokeweed.js';
import { jewelweed } from './jewelweed.js';
import { garlicMustard } from './garlic-mustard.js';
import { skunkCabbage } from './skunk-cabbage.js';
import { flyAgaric } from './fly-agaric.js';
import { turkeyTail } from './turkey-tail.js';
import { cubensis } from './cubensis.js';
import { buttonMushroom } from './button-mushroom.js';
import { porcini } from './porcini.js';
import { chanterelle } from './chanterelle.js';
import { morel } from './morel.js';
import { enoki } from './enoki.js';
import { shiitake } from './shiitake.js';
import { puffball } from './puffball.js';
import { lionsMane } from './lions-mane.js';
import { oysterMushroom } from './oyster-mushroom.js';
import { chickenOfTheWoods } from './chicken-of-the-woods.js';
import { bleedingTooth } from './bleeding-tooth.js';
import { mountainLaurel } from './mountain-laurel.js';
import { americanHolly } from './american-holly.js';
import { princessTree } from './princess-tree.js';
import { virginiaCreeper } from './virginia-creeper.js';
import { poisonIvy } from './poison-ivy.js';
import { orientalBittersweet } from './oriental-bittersweet.js';
import { japaneseHoneysuckle } from './japanese-honeysuckle.js';
import { lavender } from './lavender.js';
import { oleander } from './oleander.js';
import { hibiscus } from './hibiscus.js';
import { blackWalnut } from './black-walnut.js';
import { americanPersimmon } from './american-persimmon.js';
import { boxElder } from './box-elder.js';

export const SPECIES = {
  whiteOak,
  northernRedOak,
  redMaple,
  boxElder,
  silverMaple,
  norwayMaple,
  sycamoreMaple,
  smallLeavedLime,
  commonLime,
  englishOak,
  horseChestnut,
  londonPlane,
  europeanAsh,
  walnut,
  blackWalnut,
  shagbarkHickory,
  tulipPoplar,
  sweetgum,
  americanBeech,
  commonHornbeam,
  pine,
  loblolly,
  douglasFir,
  easternRedCedar,
  apple,
  cherry,
  blackCherry,
  blackLocust,
  commonJuniper,
  bilberry,
  raspberry,
  spicebush,
  wineberry,
  multifloraRose,
  wildHydrangea,
  mountainLaurel,
  christmasFern,
  newYorkFern,
  sensitiveFern,
  hayScentedFern,
  maidenhairFern,
  mayapple,
  commonMilkweed,
  jackInThePulpit,
  pokeweed,
  jewelweed,
  garlicMustard,
  skunkCabbage,
  flyAgaric,
  turkeyTail,
  cubensis,
  buttonMushroom,
  porcini,
  chanterelle,
  morel,
  enoki,
  shiitake,
  puffball,
  bleedingTooth,
  lionsMane,
  oysterMushroom,
  chickenOfTheWoods,
  virginiaCreeper,
  poisonIvy,
  orientalBittersweet,
  japaneseHoneysuckle,
  hydrangea,
  rhododendron,
  lilac,
  rose,
  boxwood,
  hibiscus,
  paperBirch,
  quakingAspen,
  americanSycamore,
  floweringDogwood,
  easternRedbud,
  pawpaw,
  sassafras,
  americanPersimmon,
  americanHolly,
  princessTree,
  weepingWillow,
  joshuaTree,
  soaptreeYucca,
  mojaveYucca,
  centuryPlant,
  bristleconePine,
  saguaro,
  organPipeCactus,
  ocotillo,
  creosote,
  blackbrush,
  sagebrush,
  datePalm,
  coconutPalm,
  canaryIslandDatePalm,
  royalPalm,
  queenPalm,
  mexicanFanPalm,
  californiaFanPalm,
  cabbagePalmetto,
  windmillPalm,
  pomegranate,
  fig,
  olive,
  tamarisk,
  oleander,
  lavender,
};

// Any tree can carry mushrooms on its trunk.
// And any tree is young first: one and the same tree, from a seedling to full-grown (core/grow-up.js). One that brings an age of its own, as the bristlecone pine does, keeps that.
const AGE = { key: 'age', name: 'Age: seedling to full-grown', min: 0, max: 1, step: 0.01, get: (s) => s.params.age ?? 1, set: (s, v) => { s.params.age = v; } };
for (const s of Object.values(SPECIES)) if (s.category !== 'shrub' && s.foliageType === undefined && !s.cactus) s.controls = [...(s.controls?.some((c) => c.key === 'age') ? [] : [AGE]), ...(s.controls ?? []), ...guestDials];

export const DEFAULT_SPECIES = 'whiteOak';
