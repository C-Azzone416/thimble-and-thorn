"""Run python3 scripts/make-card-art.py to rebuild the refined ink SVGs.

card-layers.json holds the shared drawing in back-to-front order. Each part
has a closed fill path, an optional open outline for joins, and optional
patches and detail lines. Keep shading and strokes in the renderer.

A drawing with "mirror": true is drawn facing left and turned round here, so
allies face right and enemies left.
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
INK = '#4e3b2a'


def mix(color, target, amount):
    def channel(i):
        a = int(color[i:i+2], 16)
        b = int(target[i:i+2], 16)
        return round(a + (b - a) * amount)
    return '#' + ''.join(f'{channel(i):02x}' for i in (1, 3, 5))


def dark(color, amount):
    return mix(color, '#2a1a14', amount)


def detail(layer):
    kind = layer['type']
    if kind == 'fill':
        return f'<path d="{layer["d"]}" fill="{layer["color"]}" opacity="{layer["opacity"]}"/>'
    if kind == 'line':
        return (f'<path d="{layer["d"]}" fill="none" stroke="{layer["color"]}" '
                f'stroke-width="{layer["width"]}" opacity="{layer["opacity"]}"/>')
    if kind != 'eye':
        raise ValueError(kind)
    x, y, r = layer['x'], layer['y'], layer['r']
    iris = layer.get('iris')
    if iris:
        eye = (f'<circle cx="{x}" cy="{y}" r="{r}" fill="{iris}" stroke="{INK}" stroke-width="1.3"/>'
               f'<circle cx="{x}" cy="{y+.3}" r="{r*.5:.2f}" fill="#2b201a"/>')
    else:
        eye = f'<circle cx="{x}" cy="{y}" r="{r}" fill="#2b201a"/>'
    return eye + f'<circle cx="{x-r*.3:.2f}" cy="{y-r*.34:.2f}" r="{max(.6, r*.27):.2f}" fill="#fdf6e2"/>'


def part(layer, key, creature):
    d, color = layer['d'], layer['color']
    outline = layer.get('outline', d)
    width = 1.05 if layer.get('fine') else (1.5 if creature else 1.4)
    # Scale the rim light and shadow down on narrow parts.
    coords = [float(v) for v in re.findall(r'-?\d*\.?\d+', d)]
    size = min(max(axis) - min(axis) for axis in (coords[::2], coords[1::2]))
    q = 1 if creature and size > 14 else min(1, size / 22)
    clip = f'<clipPath id="{key}"><path d="{d}"/></clipPath>'
    body = (f'<g clip-path="url(#{key})"><path d="{d}" fill="{dark(color, .2)}"/>'
            f'<path d="{d}" fill="{color}" transform="translate({-3.5*q:.1f} {-4*q:.1f})"/>')
    for path, fill in layer.get('patches', []):
        body += f'<path d="{path}" fill="{fill}"/>'
    light = mix(color, '#fff3d6', .35)
    body += (f'<path d="{outline}" fill="none" stroke="{light}" stroke-width="{3*q:.1f}" '
             f'opacity=".6" transform="translate({1.8*q:.1f} {2.2*q:.1f})"/></g>'
             f'<path d="{outline}" fill="none" stroke="{INK}" stroke-width="{width}"/>')
    for path in layer.get('lines', []):
        body += f'<path d="{path}" fill="none" stroke="{dark(color, .45)}" stroke-width="1" opacity=".85"/>'
    return clip, body


def landscape(name, low):
    shadow = '' if name == 'hush' else '<ellipse cx="102" cy="134.8" rx="46" ry="5" fill="#2a1a14" opacity="0.3"/>'
    return (f'<g fill="{low}" opacity=".5"><path d="M-5 30C10 8 42 14 46 30C64 34 56 58 36 54C22 68 -2 60 -5 50Z"/>'
            '<path d="M205 6C184 -2 160 8 164 24C148 30 160 48 178 42C186 52 200 48 205 40Z"/></g>'
            f'<path d="M0 130C40 122 80 134 120 130C150 126 180 130 200 124V150H0Z" fill="{dark(low,.25)}" opacity=".75"/>' + shadow)


def render(name, drawing):
    prefix = 'a' + name
    creature = 'sky' in drawing
    defs = ''
    body = '<g stroke-linecap="round" stroke-linejoin="round">'
    for i, layer in enumerate(drawing['layers']):
        if layer['type'] == 'part':
            clip, painted = part(layer, f'{prefix}{i}', creature)
            defs += clip
            body += painted
        else:
            body += detail(layer)
    body += '</g>'
    if creature:
        top, low = drawing['sky']
        scene = landscape(name, low)
        body = f'<g transform="translate(12 9.9) scale(.88)">{body}</g>'
    else:
        top, low = drawing['gradient']
        scene = drawing['scene']
        if drawing['shadow']:
            x, y, radius = drawing['shadow']
            scene += f'<ellipse cx="{x}" cy="{y}" rx="{radius}" ry="4" fill="#2a1a14" opacity=".32"/>'
    end = '.4' if creature else '1'
    defs += (f'<linearGradient id="{prefix}bg" x1="0" y1="0" x2="{end}" y2="1">'
             f'<stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{low}"/></linearGradient>')
    picture = f'<rect width="200" height="150" fill="url(#{prefix}bg)"/>{scene}{body}'
    if drawing.get('mirror'):
        picture = f'<g transform="matrix(-1 0 0 1 200 0)">{picture}</g>'
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice">'
            f'<defs>{defs}</defs>{picture}</svg>\n')


def output_path(art, name):
    """The SVG for one drawing: a plain name, inside src/art, never through a link."""
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9]*', name):
        raise ValueError(f'unsafe drawing name: {name!r}')
    path = art / f'{name}.svg'
    if path.is_symlink():
        raise ValueError(f'refusing to write through a link: {path.name}')
    return path


if __name__ == '__main__':
    art = HERE.parent / 'src' / 'art'
    if art.resolve() != HERE.resolve().parent / 'src' / 'art':
        raise ValueError('src/art must be a real folder in this repository')
    drawings = json.loads((HERE / 'card-layers.json').read_text())
    # Check every name before writing anything.
    for path, name in [(output_path(art, name), name) for name in drawings]:
        path.write_text(render(name, drawings[name]))
