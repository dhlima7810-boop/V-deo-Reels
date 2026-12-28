#!/bin/sh
cd "$(dirname "$0")" && cat src/*.js > scene.js && echo "scene.js $(wc -l < scene.js) lines"
