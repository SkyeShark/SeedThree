"""run.py <make_plant.py> <pack> <out.json> [times]   runs the script of an engine pack against the stand-in for Unreal beside this file, and writes down what
it made: assets by their path, the log, the names it used."""

import json
import runpy
import sys

import unreal

script, pack, out, *times = sys.argv[1:]
for _ in range(int(times[0]) if times else 1):
    sys.argv = [script, pack]
    runpy.run_path(script, run_name='__main__')
with open(out, 'w', encoding='utf-8') as file:
    json.dump({'assets': unreal.written(), 'log': unreal.LOG, 'used': sorted(unreal.USED)}, file)
