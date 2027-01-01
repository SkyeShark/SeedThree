SeedThree ambient audio
========================

WIND (looping bed, one per biome) — generated with Stable Audio 3 via ComfyUI,
then made into a seamless loop:
    wind_temperate.wav   leafy forest/meadow breeze
    wind_desert.wav      dry arid desert wind
Regenerate with:
    node scripts/audio/gen-wind.mjs wind_<biome>_raw.mp3 22 "<prompt ...Length: 22 seconds>"
    node scripts/audio/loop-wind.mjs wind_<biome>_raw.mp3 wind_<biome>.wav
Playback levels are set low in src/audio/ambience.js (BEDS) — a faint bed.

WAVES (the island's bed) — a CC0 recording of small waves on sand, heard from two or
three metres: https://bigsoundbank.com/small-waves-and-beach-1-s1446.html
    surf_island.wav      24 s of it, closed into a loop between two waves
Make it again from the recording with:
    node scripts/audio/surf-loop.mjs <recording> surf_island.wav 24 2.5

BIRD CALLS — random interspersed, per biome, multiple variants per kind (pick one
at random, subtle volume, fade in + out). Filenames <kind>_<n>.mp3:
    temperate:  crow_1.mp3, crow_2.mp3, mallard_1.mp3, mallard_2.mp3
    desert:     roadrunner_1.mp3, roadrunner_2.mp3, cactus_wren_1.mp3, cactus_wren_2.mp3
    island:     gull_1.mp3 to gull_8.mp3
Add more variants by dropping <kind>_<n>.mp3 here, or as one more call in the recipe.

Every recording is CC0, free for everybody and every use, and nobody has to be named:
inaturalist.org lists each of these sounds as "no rights reserved" (cc0), freesound.org
says "Creative Commons 0" on the page. Each is one piece of a longer recording, freed of
rumble and hiss, soft at both ends. Which piece, and how it is cleaned, stands in the
recipe of each bird, scripts/audio/<kind>.json. Make them again, or another bird, with:
    python scripts/audio/bird-calls.py scripts/audio/<kind>.json

MEADOW AND DESERT — about -20 LUFS each (-18.9 to -20.9):
    crow_1.mp3         American crow, four drawn-out caws, two and two, from Florida
                       https://www.inaturalist.org/observations/421652902
    crow_2.mp3         American crow, four rough caws in a row, from Vermont
                       https://www.inaturalist.org/observations/375852270
    mallard_1.mp3      the laugh of a duck, eight quacks that grow shorter and quieter,
                       from British Columbia
                       https://www.inaturalist.org/observations/262477568
    mallard_2.mp3      four rough quacks, from California (the second sound on the page)
                       https://www.inaturalist.org/observations/96423925
    roadrunner_1.mp3   greater roadrunner, five coos, each a little lower and quieter,
                       from California
                       https://www.inaturalist.org/observations/345950099
    roadrunner_2.mp3   greater roadrunner, three coos out of a juniper tree, from Texas
                       https://www.inaturalist.org/observations/305803973
    cactus_wren_1.mp3  the song of a cactus wren in Big Bend, Texas
                       https://www.inaturalist.org/observations/57281365
    cactus_wren_2.mp3  another, swelling as it goes, from Arizona
                       https://www.inaturalist.org/observations/21058794

GULLS — one call or a short group of calls each, out of eight recordings, all equally
loud (-20 LUFS, and no single cry more than 6 dB above the whole):
    gull_1.mp3   a herring gull passing over: a drawn-out cry, then four shorter ones
                 https://freesound.org/s/744592/
    gull_2.mp3   a gull wheeling over a beach: a long mew, then two short calls
                 https://freesound.org/s/524269/
    gull_3.mp3   two single cries, from Ireland
                 https://freesound.org/s/784947/
    gull_4.mp3   the end of a long call, slower and slower, from the shore of Normandy
                 https://freesound.org/s/318092/
    gull_5.mp3   two or three herring gulls answering one another over cliffs
                 https://freesound.org/s/818829/
    gull_6.mp3   the laugh of a laughing gull, the gull of the Caribbean, from Texas
                 https://www.inaturalist.org/observations/197895263
    gull_7.mp3   two laughing gulls, turn and turn about, from Virginia
                 https://www.inaturalist.org/observations/207087826
    gull_8.mp3   the whole long call of an American herring gull, from Newfoundland: a
                 drawn-out note, then eleven laughing ones
                 https://www.inaturalist.org/observations/304325761
In the app they come out of the air: from near or (mostly) far, quieter and duller with
the distance, gliding across, and now and then another one answers (ON_THE_WING in
src/audio/ambience.js).

Toggle everything with the speaker button in the bottom-left (starts muted — one
click to enable; browser autoplay policy requires that first gesture).
