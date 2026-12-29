#!/bin/sh
# usage: sheet.sh out.png still1 still2 ... (tiles 4 per row, 360x640 each)
out=$1; shift; n=$#; inputs=""; for f in "$@"; do inputs="$inputs -i $f"; done
cols=4; [ $n -lt 4 ] && cols=$n; rows=$(( (n + cols - 1) / cols ))
ffmpeg -y -v error $inputs -filter_complex "$(i=0; for f in "$@"; do printf "[%d:v]scale=360:640[s%d];" $i $i; i=$((i+1)); done; i=0; for f in "$@"; do printf "[s%d]" $i; i=$((i+1)); done; printf "xstack=inputs=%d:layout=" $n; i=0; for f in "$@"; do printf "%d_%d|" $(( (i % cols) * 360 )) $(( (i / cols) * 640 )); i=$((i+1)); done | sed 's/|$//')" $out
