#!/bin/bash
# join render parts + mix + loudnorm, then append the zuum. closing (2 s) -> out/energia-tomada.mp4 (60.0 s)
set -e; cd "$(dirname "$0")"
printf "file 'part_0.mp4'\nfile 'part_1.mp4'\nfile 'part_2.mp4'\n" > out/parts.txt
ffmpeg -v error -y -f concat -safe 0 -i out/parts.txt -c copy out/frames.mp4
ffmpeg -v error -y -i out/mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 out/mix_norm.wav
ffmpeg -v error -y -i out/frames.mp4 -i out/mix_norm.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest out/body.mp4
ffmpeg -v error -y -i out/body.mp4 -i /mnt/project-files/branding/intro-zuum-1080x1920.mp4 -filter_complex \
 "[1:v]fps=60,scale=1080:1920,setsar=1[v1];[0:v]setsar=1[v0];[1:a]aresample=48000,aformat=channel_layouts=stereo[a1];[0:a]aformat=channel_layouts=stereo[a0];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]" \
 -map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart out/energia-tomada.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 out/energia-tomada.mp4
