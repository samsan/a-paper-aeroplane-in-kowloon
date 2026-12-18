#!/bin/sh
# Downloads the CC0 source material from Poly Haven into a folder of its own, then pack_assets.py turns it into assets/.
# usage: fetch_assets.sh EMPTY_FOLDER && python3 -I tools/pack_assets.py EMPTY_FOLDER assets
set -eu
cd "$1"
get() { [ -s "$2" ] || curl -fsS --retry 4 --retry-all-errors -m 180 -A "Mozilla/5.0 (compatible; generic-client)" "https://dl.polyhaven.org/file/ph-assets/$1" -o "$2"; }
for t in white_plaster_rough_01 plastered_wall_04 concrete_wall_008 dirty_concrete cracked_concrete_wall rusty_metal_02 worn_corrugated_iron \
  painted_metal_shutter brick_wall_10 grey_roof_tiles asphalt_02 concrete_pavement granite_tile leafy_grass grass_path_2 japanese_camphor_bark \
  concrete_layers forest_leaves_03; do
  for m in diff nor_gl arm; do get "Textures/jpg/1k/$t/${t}_${m}_1k.jpg" "${t}_$m.jpg"; done
done
for m in diff alpha; do
  get "Models/jpg/1k/jacaranda_tree/jacaranda_tree_leaves_${m}_1k.jpg" "jacaranda_$m.jpg"
  get "Models/jpg/1k/island_tree_01/island_tree_01_leaves_${m}_1k.jpg" "ficus_$m.jpg"
done
get HDRIs/hdr/2k/kloofendal_38d_partly_cloudy_puresky_2k.hdr sky.hdr
