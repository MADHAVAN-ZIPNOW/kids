# Child-voice lift: plays a clip faster at a higher pitch (voice gets smaller, like a young child). Needs ffmpeg (Render: apt, PC: imageio-ffmpeg).
import subprocess, shutil, os
def _ffmpeg():
    f = shutil.which('ffmpeg')
    if f: return f
    try:
        import imageio_ffmpeg; return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception: return None
def lift(path, factor):
    if factor == 1: return True
    ff = _ffmpeg()
    if not ff: return False
    tmp = path + '.lift.mp3'
    r = subprocess.run([ff, '-y', '-loglevel', 'error', '-i', path, '-af', f'asetrate=24000*{factor},aresample=24000', '-b:a', '48k', tmp])
    if r.returncode == 0 and os.path.getsize(tmp) > 600: os.replace(tmp, path); return True
    if os.path.exists(tmp): os.remove(tmp)
    return False
