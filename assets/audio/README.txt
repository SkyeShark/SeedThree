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
    island:     gull_1.mp3 to gull_8.mp3, see below
Those of the meadow and the desert are sourced from xeno-canto (most carry their XC
number in the comment tag), trimmed/normalized with ffmpeg. Add more variants by
dropping <kind>_<n>.mp3 here.

GULLS — one call or a short group of calls each, cut out of eight recordings, freed of
rumble and hiss, soft at both ends, all equally loud (-20 LUFS). Every recording is CC0:
freesound.org says "Creative Commons 0" on its page, inaturalist.org lists the sound as
"no rights reserved" (cc0).
    gull_1.mp3   a herring gull passing over: a drawn-out cry, then four shorter ones
                 https://freesound.org/s/744592/
    gull_2.mp3   a gull wheeling over a beach: a long mew, two short calls, a long mew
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
    gull_8.mp3   a laughing gull cackling on a beach in Mexico
                 https://www.inaturalist.org/observations/357218226
Make them again with the line below; which piece of which recording, and how it is
cleaned, stands in scripts/audio/gull.json. Another bird needs no more than such a file:
    python scripts/audio/bird-calls.py scripts/audio/gull.json
In the app they come out of the air: from near or (mostly) far, quieter and duller with
the distance, gliding across, and now and then another one answers (ON_THE_WING in
src/audio/ambience.js).

Toggle everything with the speaker button in the bottom-left (starts muted — one
click to enable; browser autoplay policy requires that first gesture).
