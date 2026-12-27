#!/bin/bash
# Junta as 3 partes (60 fps), mixagem e a vinheta zuum. no final (2 s) -> 60.0 s
set -e
cd "$(dirname "$0")/out"
printf "file 'part_0.mp4'\nfile 'part_1.mp4'\nfile 'part_2.mp4'\n" > parts.txt
ffmpeg -y -v error -f concat -safe 0 -i parts.txt -c copy frames.mp4
ffmpeg -y -v error -i frames.mp4 -i mix.wav -i /mnt/project-files/branding/intro-zuum-1080x1920.mp4 -filter_complex \
 "[0:v]setpts=PTS-STARTPTS,format=yuv420p[a];[2:v]fps=60,scale=1080:1920,setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1:a=0[v];\
  [1:a]aresample=48000,apad=whole_dur=58[ma];[2:a]aresample=48000,aformat=channel_layouts=stereo[za];[ma][za]concat=n=2:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[au]" \
 -map "[v]" -map "[au]" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -r 60 -c:a aac -b:a 192k -ar 48000 -movflags +faststart ../vacina-treina-corpo.mp4
ffprobe -v error -show_entries format=duration:stream=codec_type,r_frame_rate,width,height -of compact ../vacina-treina-corpo.mp4
