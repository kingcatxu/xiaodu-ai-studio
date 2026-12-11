# Synthetic media fixtures

These files contain a solid dark frame and a generated 523 Hz tone. They contain
no actor, customer material, API responses, or production content.

`native-audio.mp4` is 1 second, 180×320, 24 fps, H.264/AAC. `silent-video.mp4`
contains the same visual track without audio. The metadata tests need no FFmpeg
installation; fixtures are checked in as ordinary test inputs.

Recreate from the repository root with FFmpeg:

```sh
ffmpeg -f lavfi -i color=c=0x12151a:s=180x320:r=24:d=1 -f lavfi -i sine=frequency=523:sample_rate=48000:duration=1 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart -shortest tests/fixtures/native-audio.mp4
ffmpeg -i tests/fixtures/native-audio.mp4 -map 0:v -c copy -an -movflags +faststart tests/fixtures/silent-video.mp4
```
