#!/bin/bash
# Junta as 3 partes (60 fps) + o trecho refeito da cena do RNA (quadros 646-978), a mixagem e a vinheta zuum. (2 s)
# -> vacina-treina-corpo.mp4, 60 s, 2 passadas a 3,7 Mbps (~30 MB: o grão de filme incha arquivos em CRF).
set -e
cd "$(dirname "$0")/out"
printf "file 'part_0.mp4'\nfile 'part_1.mp4'\nfile 'part_2.mp4'\n" > parts.txt
[ -f frames.mp4 ] || ffmpeg -y -v error -f concat -safe 0 -i parts.txt -c copy frames.mp4
[ -f frames2.mp4 ] || ffmpeg -y -v error -i frames.mp4 -i pa.mp4 -i pb.mp4 -i pc.mp4 -filter_complex \
 "[0:v]trim=end_frame=646,setpts=PTS-STARTPTS[a];[0:v]trim=start_frame=979,setpts=PTS-STARTPTS[e];[a][1:v][2:v][3:v][e]concat=n=5:v=1:a=0,format=yuv420p[v]" \
 -map "[v]" -c:v libx264 -preset fast -crf 16 -r 60 frames2.mp4
FC="[0:v]setpts=PTS-STARTPTS,format=yuv420p[a];[2:v]fps=60,scale=1080:1920,setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1:a=0[v];\
[1:a]aresample=48000,apad=whole_dur=58[ma];[2:a]aresample=48000,aformat=channel_layouts=stereo[za];[ma][za]concat=n=2:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[au]"
Z=/mnt/project-files/branding/intro-zuum-1080x1920.mp4
ffmpeg -y -v error -i frames2.mp4 -i mix.wav -i $Z -filter_complex "$FC" -map "[v]" -map "[au]" -c:v libx264 -preset medium -b:v 3700k -pass 1 -c:a aac -f null /dev/null
ffmpeg -y -v error -i frames2.mp4 -i mix.wav -i $Z -filter_complex "$FC" -map "[v]" -map "[au]" -c:v libx264 -preset medium -b:v 3700k -pass 2 -pix_fmt yuv420p -r 60 \
 -c:a aac -b:a 160k -ar 48000 -t 60 -movflags +faststart ../vacina-treina-corpo.mp4
ffprobe -v error -show_entries format=duration,size -of compact ../vacina-treina-corpo.mp4
