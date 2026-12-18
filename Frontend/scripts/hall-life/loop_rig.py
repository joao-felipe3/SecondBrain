"""
Marionete em LOOP (ex.: bardo tocando sem parar): uma malha só sobre o personagem, deformada por
ossos com pesos suaves (técnica de "mesh deform" do Spine/Rive). Não precisa de poses desenhadas
nem de placa limpa: os movimentos são pequenos e procedurais (dedilhar, marcar o ritmo com a
cabeça, bater o pé), sincronizados num andamento (bpm).

Camadas no puppet.json (de trás para a frente):
  base    repouso com as regiões que se mexem preenchidas (inpaint): se a malha sair de cima, aparece
          fundo plausível em vez de uma "segunda mão" fantasma
  figura  o repouso nas regiões que se mexem, como malha; cada vértice puxado por até 2 ossos

Config em vignettes.json, na vinheta, chave "loop_rig" (coordenadas no quadro A bruto):
  color_fit? (false: não casa a cor com a placa; recortes do extract_cutout.py), bpm, idleMs, cell? (malha: lado da célula em px do artboard; padrão 6)
  quality?, alpha_quality?, precision?, weight_precision?, thin?: tamanho do pacote (webp, casas decimais, chaves)
  bones:   {nome: {pivot, tip, parent?, region (polígono), blur, fill: plate|inpaint}} (filho: pivot = tip do pai)
           só os pixels do personagem (máscara da extração) se mexem; ao sair do lugar aparece a cena
           real (`plate`, sobre o fundo) ou o entorno preenchido (`inpaint`, ex.: mão sobre o alaúde)
  motions: {osso: {kind: strum|nod|tap|scribble|line|sway|chords, amp (graus), lag?, sway?, sway_beats?,
           period? (line/sway, em tempos), ret? (line: fração do período na volta)}}
           keys: {period, keys: [[tempo, ângulo], ...]} caminho à mão (ex.: dedo traçando a rota no mapa)
           chords: {steps: [posição por compasso], bar, lead} — a mão dos acordes troca antes do 1
           talk: {amp (graus do queixo) | talk_scale (barba descendo, escala a partir da boca), period, bursts:
                 [[de, até], ...], hz?, phase?}: sílabas irregulares nos trechos de fala; osso filho da cabeça
                 (a ponta da cabeça = articulação da mandíbula); looks[].talk: true faz falar durante o gesto
  music:   {bar, melody: ["NOTA:tempos ..." por compasso], chords: [acorde por compasso]}
           -> puppet.json "music": eventos [tempo, nota, ganho, duração] (ver arrange)
  patches: {nome: {overlay, region [x0 y0 x1 y1], bone, feather?}}  rostos do Gemini (rig.py overlay)
  amp:     {param, at0, at1, at0By?, ease? (s)}: amplitude dos movimentos pelo parâmetro (0: at0 vezes, 1: at1
           vezes), em volta da pose neutra; o ritmo não muda (o Bardo dedilha de leve parado e com vontade
           cantando). at0By {osso: at0} troca o at0 de alguns ossos (o pé dele fica parado: {"pe": 0})
  mouths:  {param, ease? (s), center, radii, feather?, shapes: [{id, src, from, to}]}: bocas desenhadas (quadro A
           inteiro com a boca editada, `src` relativo a work/) recortadas numa elipse e coladas na malha da
           figura (acompanham a cabeça); cada uma aparece pela rampa `from`..`to` do parâmetro, que o site
           liga ao som (canto do Bardo). `ease` curto: a boca acompanha as sílabas
           presos a um osso; aparecem por `blinks` (tempos das piscadas) e por `looks[].patch`
  page_flip: {spine, right, left (bordas de fora: [topo, base]), frames, curl, lift, occluders: [ossos]}
           página virando renderizada aqui; o trecho com `flip: {from, to}` (tempos) mostra os quadros
  poses:   {nome: {overlay, hand: polígono da mão nova, cover: osso cuja mão some}}; no trecho
           `pose: {name, in: [t0, t1], out: [t0, t1]}` (a mão nova fica por cima da página que vira)
           reach: {cuff, wrist, from, to, turn?, lift?, fade?}: a mão anda de `from` até `to` por um trilho
           chain: {anchor, pts: [ombro, cotovelo, pulso, ponta] na pose, rest: os mesmos no braço pendurado do
                  repouso, lag?, lag_out?, morph_out?, fh_out?, shrink_out?, swap_at?, swap_s?, fh_early?, zeta?, zeta_out?, lead?, anticipation?, tremor?, blend?, turn?, fade_s?}: braço de
                  3 segmentos preso ao osso `anchor`; cada segmento chega `lag` s depois do anterior (arrasto),
                  sobe com mola (passa um pouco do ponto), recua antes de levantar e treme de leve ao segurar
           rest_poly / rest_mode ("diff" | "refine") / rest_band / rest_cut: recorte do braço do repouso (a camada que
                  se mistura com o braço da pose); `refine` guia o GrabCut por rest_poly
           front: [{poly, bone, band?, refine?, cut?}]: pedaços do repouso desenhados POR CIMA do braço durante o gesto
                  (o braço passa por trás da barba, do braço da frente)
           cover_bone: osso do corpo a que o tampão fica preso (acompanha respiração e inclinação)
           motions[].breathe: amplitude (fração) da escala do osso: peito expandindo (breathe_period em tempos)
           fade: fração da janela in/out que dura o dissolve da pose (sem chain/reach; padrão 1)
           looks[].patch_ramp: [sobe de, até, desce de, até] (tempos): entrada/saída do rosto do `patch`
           free: true: o recorte da pose não é limitado pela máscara da extração (braço esticado longe do corpo)
           patches[].cut: "figure" (+ cut_thresh): silhueta do repouso + o que mudou fora dela (diff_cut), em vez da caixa
           refine: true: `hand` é um contorno grosso (ou lista de contornos) e o GrabCut acha a borda de tinta;
                   "diff": o braço é o que difere da cena limpa (`clean`) dentro do contorno (thr, band, min_part)
           cover: osso cuja região é coberta (opcional) + cover_extra: polígonos; clean: cena sem a peça (Gemini)
  vars:    {nome: {max}} + nos trechos `effects: [{var, add|to, from, until}]` e `weightBy`
           looks[].seq: [q1, ..., final] + patch_ramp [a,b,c,e]: o giro passa por quadros intermediários (ver head_tween.py)
  anims:   [{name, beats, weight?, blinks?, looks?: [{bone, angle, from, to, quiet?, quiet_gain?, patch?, spring?: {zeta, rise, fall}, shake?: {amp, hz}}]}]  (looks: vira e volta entre
           os tempos from..to; `quiet`: ossos que param nesse meio tempo; beats = múltiplo da música)

  python Frontend/scripts/hall-life/loop_rig.py --only stair-bard [--site]
"""
from __future__ import annotations

import argparse
import json
import math
import shutil

import cv2
import numpy as np
from PIL import Image

import common as C
import extract as X
import rig as RG
import rive_rig as RR

FPS = RR.FPS
STEP = 2  # keyframe a cada 2 quadros (60 fps): o player interpola linear entre eles


def poly_art(poly, A, size) -> np.ndarray:
    pts = np.array([RR.pt(A, p)[:2] for p in poly], np.float32)
    m = np.zeros((size[1], size[0]), np.uint8)
    cv2.fillPoly(m, [np.round(pts).astype(np.int32)], 1)
    return m.astype(np.float32)


def beat_shape(kind: str, p: float) -> float:
    """Posição normalizada dentro de um tempo (p em [0, 1)), contínua e suave entre tempos."""
    if kind == "strum":  # desce rápido pelas cordas no tempo, sobe devagar até o próximo
        return -math.cos(math.pi * p / 0.3) if p < 0.3 else math.cos(math.pi * (p - 0.3) / 0.7)
    if kind == "nod":  # a cabeça acompanha a batida (desce logo depois do tempo e volta)
        return math.sin(math.pi * ((p + 0.9) % 1.0)) ** 2
    if kind == "tap":  # ponta do pé sobe na segunda metade e bate NO tempo
        u = min(1.0, max(0.0, (p - 0.5) / 0.5))
        return math.sin(math.pi * u) ** 2
    if kind == "scribble":  # pena escrevendo: voltinhas rápidas e irregulares (frequências inteiras: fecha no tempo)
        return 0.65 * math.sin(2 * math.pi * 5 * p) + 0.35 * math.sin(2 * math.pi * 3 * p + 0.8)
    raise ValueError(kind)


def talk_open(mo: dict, beat: float, beat_s: float, gate: float = 0.0) -> float:
    """Abertura da boca (0..1) falando: sílabas irregulares (~4 por segundo) dentro dos trechos de fala
    (`bursts`: [[de, até], ...] em tempos, repetidos a cada `period`) ou onde `gate` (um olhar com talk) liga."""
    u = beat % mo.get("period", 12)
    for b0, b1 in mo.get("bursts", []):
        e = min(1.0, max(0.0, (u - b0) / 0.25), max(0.0, (b1 - u) / 0.25)) if b0 <= u <= b1 else 0.0
        gate = max(gate, e)
    if gate <= 0:
        return 0.0
    t = beat * beat_s + mo.get("phase", 0.0)
    hz = mo.get("hz", 4.2)
    v = 0.6 * math.sin(2 * math.pi * hz * t) + 0.4 * math.sin(2 * math.pi * hz * 0.67 * t + 1.3)
    v = max(0.0, v) ** 0.8  # boca fecha entre sílabas (não fica entreaberta o tempo todo)
    pause = 0.5 + 0.5 * math.sin(2 * math.pi * 0.37 * t + 2.1)  # respira entre frases
    return gate * v * min(1.0, 0.35 + pause)


def motion_value(mo: dict, beat: float) -> float:
    """Ângulo (graus) de um movimento no tempo `beat` (contado desde o início do trecho)."""
    if mo["kind"] == "talk":  # ângulo do queixo; a parte em escala (barba) sai em `talk_scale`
        return mo.get("amp", 0.0) * talk_open(mo, beat, mo.get("_beat_s", 1.0))
    if mo["kind"] == "chords":  # mão dos acordes: uma posição por compasso, troca pouco antes do 1
        bar, steps = mo.get("bar", 4), mo["steps"]
        k = int(beat // bar)
        u = beat - k * bar
        cur, nxt = steps[k % len(steps)], steps[(k + 1) % len(steps)]
        lead = mo.get("lead", 0.35)
        s = 0.0 if u < bar - lead else (lambda x: x * x * (3 - 2 * x))((u - (bar - lead)) / lead)
        return mo["amp"] * (cur + (nxt - cur) * s)
    if mo["kind"] == "line":  # escrevendo uma linha: avança devagar e volta rápido para a próxima
        u = (beat % mo["period"]) / mo["period"]
        r = mo.get("ret", 0.15)  # fração do período gasta na volta (menor = mais seco)
        saw = u / (1 - r) if u < 1 - r else 1 - (lambda x: x * x * (3 - 2 * x))((u - (1 - r)) / r)
        return mo["amp"] * (saw - 0.5)
    if mo["kind"] == "sway":  # balanço lento
        return mo["amp"] * math.sin(2 * math.pi * beat / mo["period"])
    if mo["kind"] == "keys":  # caminho escrito à mão: [[tempo, ângulo], ...] num período, suave entre as chaves
        u = beat % mo["period"]
        ks = mo["keys"]
        for (t0, a0), (t1, a1) in zip(ks, ks[1:]):
            if t0 <= u <= t1:
                x = (u - t0) / max(t1 - t0, 1e-9)
                return a0 + (a1 - a0) * x * x * (3 - 2 * x)
        return ks[-1][1]
    off = mo["amp"] * beat_shape(mo["kind"], (beat - mo.get("lag", 0.0)) % 1.0)
    if mo.get("sway"):  # balanço lento (período em tempos; divide o trecho)
        off += mo["sway"] * math.sin(2 * math.pi * beat / mo.get("sway_beats", 8))
    return off


CHORDS = {  # baixo + 3 notas do acorde, na região do alaúde
    "Am": ["A2", "A3", "C4", "E4"],
    "C": ["C3", "G3", "C4", "E4"],
    "G": ["G2", "G3", "B3", "D4"],
    "Em": ["E2", "E3", "G3", "B3"],
    "E": ["E2", "E3", "G#3", "B3"],
    "F": ["F2", "F3", "A3", "C4"],
    "Dm": ["D3", "A3", "D4", "F4"],
}


def arrange(m: dict, bpm: float) -> dict:
    """Partitura compacta -> eventos [tempo, nota, ganho, duração em tempos].

    melody: um texto por compasso, "NOTA:duração" (ex.: "E5:1.5 F5:.5 E5:1");
    chords: um acorde por compasso. Acompanhamento de alaúde dedilhado em 3/4: baixo no 1, duas notas
    do acorde no 2 e no 3 (levemente arpejadas)."""
    bar = m["bar"]
    events = []
    for k, (mel, ch) in enumerate(zip(m["melody"], m["chords"])):
        t0 = k * bar
        bass, *upper = CHORDS[ch]
        events.append([t0, bass, 0.75, bar])
        for b in range(1, bar):
            pair = upper[:2] if b % 2 else upper[1:]
            events += [[t0 + b, pair[0], 0.32, 1.2], [t0 + b + 0.04, pair[1], 0.3, 1.2]]
        t = t0
        for tok in mel.split():
            note, dur = tok.split(":")
            events.append([round(t, 4), note, 0.7, float(dur)])
            t += float(dur)
        if abs(t - t0 - bar) > 1e-6:
            raise SystemExit(f"compasso {k + 1} soma {t - t0} tempos (esperado {bar}): {mel}")
    events.sort(key=lambda e: e[0])
    return {"bpm": bpm, "bar": bar, "length": bar * len(m["melody"]), "events": events}


def smooth(x: float, a: float, b: float) -> float:
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def spring_step(t: float, zeta: float, omega: float) -> float:
    """Resposta de uma mola subamortecida a um degrau (0 -> 1): parte devagar, passa um pouco do ponto e
    assenta. É o que faz um braço "pesar" em vez de deslizar como uma tábua."""
    if t <= 0:
        return 0.0
    if zeta >= 1:  # criticamente amortecida: assenta sem passar do ponto (braço que relaxa e para ao lado do corpo)
        return 1 - math.exp(-omega * t) * (1 + omega * t)
    k = math.sqrt(1 - zeta * zeta)
    return 1 - math.exp(-zeta * omega * t) * (math.cos(omega * k * t) + zeta / k * math.sin(omega * k * t))


def look_env(lk: dict, beat: float, beat_s: float) -> float:
    """Quanto do olhar `lk` está valendo no tempo `beat` (0..1): padrão = sen² suave; com `spring` o giro
    arranca devagar, passa um pouco do ponto e assenta (e solta do mesmo jeito): cabeça com inércia."""
    sp = lk.get("spring")
    if not sp:
        u = min(1.0, max(0.0, (beat - lk["from"]) / (lk["to"] - lk["from"])))
        return math.sin(math.pi * u) ** 2
    t, t0, t1 = beat * beat_s, lk["from"] * beat_s, lk["to"] * beat_s
    if t <= t0 or t >= t1:
        return 0.0
    z, rise, fall = sp.get("zeta", 0.6), sp.get("rise", 0.4), sp.get("fall", 0.5)
    w = lambda dur: (5.8 / dur) if z >= 1 else math.pi / (0.9 * dur) / math.sqrt(1 - z * z)  # noqa: E731
    up = spring_step(t - t0, z, w(rise))
    down = spring_step(t - (t1 - fall), z, w(fall))
    return (up - down) * (1 - smooth(t, t1 - 0.12, t1))


def inv_smooth(f: float) -> float:
    """Inversa do smoothstep: tempo (0..1) em que um giro com ease-in/out chega à fração `f` do caminho."""
    f = min(1.0, max(0.0, f))
    return 0.5 - math.sin(math.asin(1 - 2 * f) / 3)


def expand_seq(lk: dict) -> list[dict]:
    """Um olhar `seq: [q1, q2, ..., final]` com `patch_ramp: [a, b, c, e]`: a cabeça gira por uma ÚNICA curva
    contínua com ease-in/out (arranca e freia uma vez só) de a até b, segura, e volta de c até e.

    O "avanço" p vai de 0 (repouso, a cabeça de baixo, sempre opaca) a N = len(seq). O quadro j sobe LINEAR
    enquanto p passa de j a j+1: um logo depois do outro, sem patamar entre eles, então a mistura das poses
    anda na velocidade da curva (antes cada quadro subia com curva suave e parava: a cabeça andava em pulsos).
    Devolve olhares simples (patch + patch_ramp + linear).

    Cada quadro é desenhado POR CIMA do anterior (a ordem de `patches` segue a da sequência): o novo sobe
    enquanto o antigo continua opaco embaixo e só some, de uma vez, quando o novo termina de subir. Sem isso,
    dois quadros a 50% cobrem só 75% e a cabeça de baixo transparece durante a troca. Na saída é o inverso:
    o de baixo volta ao 100% um instante antes de o de cima começar a descer."""
    seq = lk["seq"]
    a, b, c, e = lk["patch_ramp"]
    n = len(seq)
    t_in = lambda q: a + (b - a) * inv_smooth(q / n)  # noqa: E731  (instante em que o avanço chega a q, na ida)
    t_out = lambda q: c + (e - c) * inv_smooth((n - q) / n)  # noqa: E731  (na volta: de N até 0)
    snap = 0.008  # sobe/desce "de uma vez" (menos de meio quadro): só ocorre debaixo de um quadro opaco
    out = []
    if lk.get("step"):
        # pose a pose: cada quadro entra de uma vez e fica sozinho até o próximo (sem mistura entre dois quadros,
        # que num braço que atravessa o corpo vira borrão). O quadro j ocupa o trecho em que o avanço vai de j a j+1.
        for j, name in enumerate(seq):
            on = t_in(j)
            if j < n - 1:
                out.append({"patch": name, "patch_ramp": [on, on + snap, t_in(j + 1) + snap, t_in(j + 1) + 2 * snap], "linear": True})
                back = t_out(j + 1) - 2 * snap  # na volta reaparece por baixo do j+1 um instante antes de ele sumir
                out.append({"patch": name, "patch_ramp": [back, back + snap, t_out(j), t_out(j) + snap], "linear": True})
            else:
                out.append({"patch": name, "patch_ramp": [on, on + snap, t_out(j), t_out(j) + snap], "linear": True})
        return out
    for j, name in enumerate(seq):
        rise = [t_in(j), t_in(j + 1)]
        # ida: sobe linear no seu trecho; os intermediários caem quando o quadro de cima termina de subir
        if j < n - 1:
            drop = t_in(j + 2)
            out.append({"patch": name, "patch_ramp": [*rise, drop, drop + snap], "linear": True})
            # volta: o de cima (j+1) desce em [t_out(j+2), t_out(j+1)]; este já está cheio embaixo e desce depois
            up = t_out(j + 2) - snap
            out.append({"patch": name, "patch_ramp": [up, up + snap, t_out(j + 1), t_out(j)], "linear": True})
        else:  # o final: sobe na ida, segura, e desce na volta (por cima do penúltimo)
            out.append({"patch": name, "patch_ramp": [*rise, t_out(j + 1), t_out(j)], "linear": True})
    return out


THIN_TOL = {"rotation": 2e-4, "length": 0.05, "scale": 1e-4, "opacity": 0.004}


def thin(keys: list, tol: float) -> list:
    """Tira as chaves que a interpolação linear do player já reproduz (erro <= tol): mesmo movimento,
    JSON bem menor. Guloso: estende cada segmento enquanto todas as chaves do meio cabem nele."""
    if len(keys) <= 2:
        return keys
    out = [keys[0]]
    i = 0
    while i < len(keys) - 1:
        j = i + 1
        while j + 1 < len(keys):
            (f0, v0), (f1, v1) = keys[i], keys[j + 1]
            if all(abs(v0 + (v1 - v0) * (fm - f0) / (f1 - f0) - vm) <= tol for fm, vm in keys[i + 1:j + 1]):
                j += 1
            else:
                break
        out.append(keys[j])
        i = j
    return out


def poly_mask_dil(m: np.ndarray, r: int) -> np.ndarray:
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))


def diff_cut(a: np.ndarray, img: np.ndarray, region, thresh: float = 30) -> np.ndarray:
    """Máscara do que mudou entre o repouso `a` e o quadro `img` (já alinhado e com a cor casada), dentro de
    `region`: diferença acima de `thresh`, sem pontinhos, buracos fechados, folga de ~8 px e borda suave."""
    x0, y0, x1, y1 = region
    d = np.abs(cv2.GaussianBlur(a.astype(np.float32), (0, 0), 2) - cv2.GaussianBlur(img.astype(np.float32), (0, 0), 2)).max(axis=2)
    m = np.zeros(d.shape, np.uint8)
    m[y0:y1, x0:x1] = d[y0:y1, x0:x1] > thresh
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    m = np.isin(lab, [i for i in range(1, n) if stats[i, 4] > 1500]).astype(np.uint8)
    hh, ww = m.shape
    ff = m.copy()
    cv2.floodFill(ff, np.zeros((hh + 2, ww + 2), np.uint8), (0, 0), 1)
    m = m | (1 - ff)  # buracos fechados
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    return np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 5) * 1.3, 0, 1)


def refine_cut(a: np.ndarray, poly_mask: np.ndarray, band: int = 14, cuts: list | None = None) -> np.ndarray:
    """Recorte justo a partir de um contorno traçado à mão: miolo = certo, faixa de `band` px dos dois
    lados da linha = em dúvida, fora = fundo. O GrabCut decide a faixa pela cor (a borda cai na linha
    de tinta do desenho, sem lascas do fundo). Devolve máscara 0..1 suave."""
    h, w = a.shape[:2]
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * band + 1, 2 * band + 1))
    inner = cv2.erode(poly_mask, k)
    outer = cv2.dilate(poly_mask, k)
    gc = np.full((h, w), cv2.GC_BGD, np.uint8)
    gc[outer > 0] = cv2.GC_PR_BGD
    gc[poly_mask > 0] = cv2.GC_PR_FGD
    gc[inner > 0] = cv2.GC_FGD
    ys, xs = np.where(outer > 0)
    y0, y1 = max(0, ys.min() - 20), min(h, ys.max() + 21)
    x0, x1 = max(0, xs.min() - 20), min(w, xs.max() + 21)
    sub = gc[y0:y1, x0:x1].copy()
    cv2.grabCut(cv2.cvtColor(a, cv2.COLOR_RGB2BGR)[y0:y1, x0:x1], sub, None, np.zeros((1, 65), np.float64),
                np.zeros((1, 65), np.float64), 8, cv2.GC_INIT_WITH_MASK)
    fg = np.zeros((h, w), np.uint8)
    fg[y0:y1, x0:x1] = ((sub == cv2.GC_FGD) | (sub == cv2.GC_PR_FGD)).astype(np.uint8)
    # fica o pedaço principal; fecha buraquinhos (traço fino de tinta dentro do braço)
    n_, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    if n_ > 2:
        fg = (lab == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    # a linha de tinta do contorno é do braço: recoloca a tinta escura encostada no recorte
    lum = a.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    ink = (lum < 85).astype(np.uint8) & poly_mask_dil(poly_mask, band)
    fg = fg | (cv2.dilate(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) & ink)
    for poly in cuts or []:
        cv2.fillPoly(fg, [np.array(poly, np.int32)], 0)
    hole_fill = fg.copy()
    cv2.floodFill(hole_fill, None, (0, 0), 1)
    fg = fg | (1 - hole_fill)
    return np.clip(cv2.GaussianBlur(fg.astype(np.float32), (0, 0), 0.9), 0, 1)


def diff_mask(img: np.ndarray, clean: np.ndarray, polys: list, band: int = 14, thr: float = 26,
              min_part: int = 1500, cuts: list | None = None) -> np.ndarray:
    """O que `img` tem a mais que `clean` (a mesma cena sem a peça), dentro de contornos grossos: recorte da
    peça sem GrabCut (serve onde ela e o fundo têm quase a mesma cor). Devolve máscara 0..1 suave."""
    h, w = img.shape[:2]
    pm = np.zeros((h, w), np.uint8)
    for poly in polys:
        cv2.fillPoly(pm, [np.array(poly, np.int32)], 1)
    pm = cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * band + 1,) * 2))
    dd = np.linalg.norm(cv2.GaussianBlur(img, (0, 0), 1.5).astype(np.float32)
                        - cv2.GaussianBlur(clean, (0, 0), 1.5).astype(np.float32), axis=2)
    hb = ((dd > thr) & (pm > 0)).astype(np.uint8)
    hb = cv2.morphologyEx(hb, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    hb = cv2.morphologyEx(hb, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    n_, lab, stats, _ = cv2.connectedComponentsWithStats(hb)
    hb = np.isin(lab, [k for k in range(1, n_) if stats[k, cv2.CC_STAT_AREA] >= min_part]).astype(np.uint8)
    holes = hb.copy()
    cv2.floodFill(holes, None, (0, 0), 1)
    hb = hb | (1 - holes)
    for poly in cuts or []:
        cv2.fillPoly(hb, [np.array(poly, np.int32)], 0)
    return np.clip(cv2.GaussianBlur(hb.astype(np.float32), (0, 0), 1.0), 0, 1)


def hand_silhouettes(a: np.ndarray, polys: list) -> np.ndarray:
    """Silhueta exata das mãos (GrabCut a partir dos polígonos dos ossos): a página que vira passa
    POR BAIXO delas. Devolve máscara 0..1 no quadro bruto."""
    h, w = a.shape[:2]
    out = np.zeros((h, w), np.float32)
    bgr = cv2.cvtColor(a, cv2.COLOR_RGB2BGR)
    for poly in polys:
        pm = np.zeros((h, w), np.uint8)
        cv2.fillPoly(pm, [np.array(poly, np.int32)], 1)
        near = cv2.dilate(pm, np.ones((41, 41), np.uint8))
        core = cv2.erode(pm, np.ones((25, 25), np.uint8))
        gc = np.full((h, w), cv2.GC_BGD, np.uint8)
        gc[near > 0] = cv2.GC_PR_BGD
        gc[pm > 0] = cv2.GC_PR_FGD
        gc[core > 0] = cv2.GC_FGD
        ys, xs = np.where(near > 0)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sub = gc[y0:y1, x0:x1].copy()
        cv2.grabCut(bgr[y0:y1, x0:x1], sub, None, np.zeros((1, 65), np.float64),
                    np.zeros((1, 65), np.float64), 6, cv2.GC_INIT_WITH_MASK)
        fg = ((sub == cv2.GC_FGD) | (sub == cv2.GC_PR_FGD)).astype(np.uint8)
        fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        out[y0:y1, x0:x1] = np.maximum(out[y0:y1, x0:x1], fg.astype(np.float32))
    return np.clip(cv2.GaussianBlur(cv2.dilate(out, np.ones((3, 3), np.uint8)), (0, 0), 1.0), 0, 1)


def flip_frames(a: np.ndarray, pf: dict, n: int) -> list[tuple[np.ndarray, np.ndarray]]:
    """Página virando (2D clássico): a página da direita gira em volta da lombada, sobe em perspectiva,
    curva na borda e pousa à esquerda. Frente = textura da página direita; verso = da página esquerda
    (ao pousar, o livro fica idêntico ao começo: o loop não salta). Devolve n quadros (rgb, alfa) brutos."""
    h, w = a.shape[:2]
    st_, sb_ = np.array(pf["spine"][0], float), np.array(pf["spine"][1], float)
    rt_, rb_ = np.array(pf["right"][0], float), np.array(pf["right"][1], float)
    lt_, lb_ = np.array(pf["left"][0], float), np.array(pf["left"][1], float)
    up = np.array([0.0, -1.0]) * pf.get("lift", 0.7) * float(np.linalg.norm(rt_ - st_))
    curl = pf.get("curl", 0.6)
    NS, NT = 18, 10

    def page_pt(outer_t, outer_b, s, t):
        sp = st_ + (sb_ - st_) * t
        return sp + ((outer_t + (outer_b - outer_t) * t) - sp) * s

    def pos(s, t, phi):
        # segura pelo canto: subindo, a borda de fora vai na frente; caindo, ela fica para trás (curva)
        ph = phi + curl * s * s * math.sin(2 * phi)
        sp = st_ + (sb_ - st_) * t
        if ph <= math.pi / 2:
            u = (rt_ + (rb_ - rt_) * t) - sp
            return sp + s * (math.cos(ph) * u + math.sin(ph) * up), ph
        u = (lt_ + (lb_ - lt_) * t) - sp
        return sp + s * (-math.cos(ph) * u + math.sin(ph) * up), ph

    frames = []
    for k in range(1, n + 1):
        e = k / (n + 1)
        phi = math.pi * e * e * (3 - 2 * e)
        rgb = np.zeros((h, w, 3), np.float32)
        al = np.zeros((h, w), np.float32)
        border = []
        for i in range(NS):
            for j in range(NT):
                s0, s1, t0, t1 = i / NS, (i + 1) / NS, j / NT, (j + 1) / NT
                corners = [(s0, t0), (s1, t0), (s1, t1), (s0, t1)]
                dst = np.array([pos(s_, t_, phi)[0] for s_, t_ in corners], np.float32)
                ph_c = pos((s0 + s1) / 2, (t0 + t1) / 2, phi)[1]
                front = ph_c <= math.pi / 2
                ot, ob = (rt_, rb_) if front else (lt_, lb_)
                src = np.array([page_pt(ot, ob, s_, t_) for s_, t_ in corners], np.float32)
                x0, y0 = np.floor(dst.min(0)).astype(int) - 1
                x1, y1 = np.ceil(dst.max(0)).astype(int) + 2
                x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
                if x1 - x0 < 2 or y1 - y0 < 2:
                    continue
                M = cv2.getPerspectiveTransform(src, dst - np.array([x0, y0], np.float32))
                patch = cv2.warpPerspective(a, M, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR,
                                            borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
                mk = np.zeros((y1 - y0, x1 - x0), np.uint8)
                cv2.fillConvexPoly(mk, np.round(dst - [x0, y0]).astype(np.int32), 1)
                shade = (0.78 + 0.22 * abs(math.cos(ph_c))) * (1.0 if front else 0.93)
                sel = mk > 0
                rgb[y0:y1, x0:x1][sel] = patch[sel] * shade
                al[y0:y1, x0:x1][sel] = 1
        # contorno da folha no traço do desenho (marrom-escuro), como as outras bordas do livro
        edge = [pos(s_, 0, phi)[0] for s_ in np.linspace(0, 1, NS + 1)]
        edge += [pos(1, t_, phi)[0] for t_ in np.linspace(0, 1, NT + 1)]
        edge += [pos(s_, 1, phi)[0] for s_ in np.linspace(1, 0, NS + 1)]
        line = np.zeros((h, w), np.uint8)
        cv2.polylines(line, [np.round(np.array(edge)).astype(np.int32)], False, 1, pf.get("stroke", 7), cv2.LINE_AA)
        lm = cv2.GaussianBlur(line.astype(np.float32), (0, 0), 1.0)[..., None]
        rgb = rgb * (1 - lm) + np.array(pf.get("ink", [58, 30, 20]), np.float32) * lm
        al = np.maximum(al, lm[..., 0])
        frames.append((rgb, np.clip(cv2.GaussianBlur(al, (0, 0), 0.8), 0, 1)))
    return frames


def build(v: dict, st: dict) -> None:
    vid = v["id"]
    cfg = v["loop_rig"]
    out_dir = RR.RIVE_DIR / vid
    out_dir.mkdir(parents=True, exist_ok=True)
    for p in out_dir.iterdir():
        shutil.rmtree(p) if p.is_dir() else p.unlink()
    a = RG.load_rest(v, st)
    h, w = a.shape[:2]
    A, (AW, AH), _ = RR.raw_to_art(v, st, a)
    gains, offs = RR.color_fit(a, A, v)
    if not v["loop_rig"].get("color_fit", True):  # recorte do extract_cutout.py: as cores do desenho já valem
        gains, offs = np.ones(3), np.zeros(3)
    doc = RR.Doc()
    Q = int(cfg.get("quality", 92))  # webp: qualidade das cores e do alfa (menor = pacote menor)
    AQ = int(cfg.get("alpha_quality", 100))
    PR = int(cfg.get("precision", 2))  # casas decimais das posições da malha no JSON
    WP = int(cfg.get("weight_precision", 4))

    # recorte = máscara da extração; fora dela, pixel da cena (como no rive_rig)
    union = np.asarray(Image.open(C.EXTRACT / vid / "mask-union.png"), np.float32) / 255
    alpha_p = np.asarray(Image.open(C.EXTRACT / vid / "alpha.png"), np.float32) / 255
    meta = json.loads((C.EXTRACT / vid / "meta.json").read_text(encoding="utf-8"))
    cx0, cy0, cx1, cy1 = meta["crop_in_plate"]
    up = lambda m: cv2.resize(m[cy0:cy1, cx0:cx1], (AW, AH), interpolation=cv2.INTER_LINEAR)  # noqa: E731
    plate = X.to_np(Image.open(C.PLATES / f"{vid}.png")).astype(np.float32)
    plate_art = cv2.resize(plate[cy0:cy1, cx0:cx1], (AW, AH), interpolation=cv2.INTER_LINEAR)
    restore = np.clip(cv2.GaussianBlur(1 - up(union), (0, 0), RR.K * 1.0), 0, 1)[..., None]
    alpha = up(alpha_p)

    def art_of(img):
        rgb, _ = RR.to_art(img, np.ones((h, w), np.float32), A, (AW, AH), gains, offs)
        return rgb * (1 - restore) + plate_art * restore

    # SÓ o personagem se mexe: a máscara da extração (onde o desenho difere da cena vazia) separa o
    # bardo do fundo; a malha não arrasta degraus/corrimão junto com a cabeça
    person = np.clip(cv2.GaussianBlur(up(union), (0, 0), 0.8), 0, 1)
    rest_art = art_of(a)

    # influência de cada osso = região borrada (só dentro do personagem)
    names = list(cfg["bones"])
    infl = []
    for n in names:
        m = poly_art(cfg["bones"][n]["region"], A, (AW, AH))
        sig = cfg["bones"][n].get("blur", 6) * RR.K
        infl.append(np.clip(cv2.GaussianBlur(m, (0, 0), sig) * 1.6, 0, 1) * person)
    moving = cv2.dilate((np.max(infl, axis=0) > 0.003).astype(np.uint8), np.ones((9, 9), np.uint8))

    # base: o que aparece quando uma parte sai do lugar. Sobre o fundo (cabeça, pé): a cena REAL sem o
    # personagem (placa); sobre o próprio corpo/instrumento (mão no alaúde): preenchido pelo entorno
    base_rgb = rest_art.copy()
    base_al = alpha.copy()
    grow = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))
    for n, mi in zip(names, infl):
        hole = cv2.dilate(((mi > 0.05) & (person > 0.3)).astype(np.uint8), grow)
        fill = cfg["bones"][n].get("fill", "plate")
        if fill == "plate" or fill.endswith(".png"):  # cena sem o personagem, ou sem a peça (Gemini)
            src = plate_art if fill == "plate" else art_of(RG.load_like(RG.raw_dir(v) / fill, a))
            soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.5)[..., None]
            base_rgb = base_rgb * (1 - soft) + src * soft
        else:
            u8 = np.clip(base_rgb, 0, 255).astype(np.uint8)
            base_rgb = cv2.inpaint(u8, hole * 255, 5, cv2.INPAINT_TELEA).astype(np.float32)
    pfb = cfg.get("page_flip") or {}
    arm_hole = None
    if pfb.get("front"):  # embaixo do braço que vira peça própria: a cena sem ele, no contorno todo
        fill = cfg["bones"][pfb["occluders"][0]].get("fill", "")
        if fill.endswith(".png"):
            fm = np.zeros((h, w), np.uint8)
            for poly in pfb["front"]:
                cv2.fillPoly(fm, [np.array(poly, np.int32)], 1)
            fm = cv2.dilate(fm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))).astype(np.float32)
            _, fa = RR.to_art(a, np.clip(cv2.GaussianBlur(fm, (0, 0), 3), 0, 1), A, (AW, AH), gains, offs)
            src = art_of(RG.load_like(RG.raw_dir(v) / fill, a))
            base_rgb = base_rgb * (1 - fa[..., None]) + src * fa[..., None]
            base_al = np.maximum(base_al, fa * alpha)
            arm_hole = fa
    base_asset = doc.asset(out_dir, "base", base_rgb, base_al, Q, AQ)
    # braço com contorno traçado (page_flip.front): na zona dos ossos dele só o contorno se mexe; o
    # avental atrás da pena fica na base (senão gira junto quando a mão levanta)
    fig_al = alpha * moving * person
    pf_ = cfg.get("page_flip") or {}
    front_rigid, rigid_w = None, []
    if pf_.get("front"):
        fm = np.zeros((h, w), np.float32)
        for poly in pf_["front"]:
            cv2.fillPoly(fm, [np.array(poly, np.int32)], 1.0)
        _, front_art = RR.to_art(a, np.clip(cv2.GaussianBlur(fm, (0, 0), 1.2), 0, 1), A, (AW, AH), gains, offs)
        zone = np.max([infl[names.index(b)] for b in pf_["occluders"]], axis=0)
        zone = np.clip(zone * 4, 0, 1)
        fig_al = fig_al * (1 - zone)  # o braço vira peça própria (maos_frente), por cima da folha
        if arm_hole is not None:  # inclusive o que do contorno cai fora das regiões dos ossos
            fig_al = fig_al * (1 - np.clip(arm_hole * 1.5, 0, 1))
        front_rigid = np.ones((AH, AW), np.float32)
        # peso de cada osso do braço sem a máscara da pessoa e bem espalhado (cobre o contorno todo)
        rigid_w = [np.clip(cv2.GaussianBlur(poly_art(cfg["bones"][n]["region"], A, (AW, AH)), (0, 0), 6 * RR.K) * 2, 0, 1)
                   if n in pf_["occluders"] else np.zeros((AH, AW), np.float32) for n in names]
    fig_asset = doc.asset(out_dir, "figura", rest_art, fig_al, Q, AQ)

    # bocas: a pintura da boca editada, só na elipse, desenhada com a malha da figura (meshFrom)
    mouths, mcfg = [], cfg.get("mouths")
    if mcfg:
        ell = np.zeros((h, w), np.float32)
        cv2.ellipse(ell, tuple(mcfg["center"]), tuple(mcfg["radii"]), 0, 0, 360, 1.0, -1)
        ell = cv2.GaussianBlur(ell, (0, 0), mcfg.get("feather", 9))
        for s in mcfg["shapes"]:
            rgb, al = RR.to_art(RG.load_like(C.WORK / s["src"], a), ell, A, (AW, AH), gains, offs)
            asset = doc.asset(out_dir, s["id"], rgb, al * person, Q, AQ)
            # borda 100% transparente: a malha da figura passa do retângulo e a textura repete a borda
            f, x, y, iw, ih = doc.images[asset[0]]
            im = Image.open(out_dir / f)
            pad = Image.new("RGBA", (iw + 4, ih + 4), (0, 0, 0, 0))
            pad.paste(im, (2, 2))
            pad.save(out_dir / f, "WEBP", quality=Q, alpha_quality=AQ, method=6)
            doc.images[asset[0]] = [f, x - 2, y - 2, iw + 4, ih + 4]
            mouths.append({"id": s["id"], "image": asset[0], "opacity": 1, "meshFrom": "figura",
                           "opacityBy": {"param": mcfg["param"], "from": s["from"], "to": s["to"]}})

    # ossos: raiz parada + móveis (filho começa na ponta do pai)
    bones = [{"id": "fixo", "parent": None, "x": 0.0, "y": 0.0, "rotation": 0.0, "length": 1.0}]
    world: dict[str, list[float]] = {"fixo": [1, 0, 0, 1, 0, 0]}
    rest_rot: dict[str, float] = {}  # rotação de repouso (relativa ao pai)
    abs_rot: dict[str, float] = {}  # ângulo no mundo
    for name, b in cfg["bones"].items():
        p0, p1 = RR.pt(A, b["pivot"]), RR.pt(A, b["tip"])
        d = p1 - p0
        th, ln = math.atan2(d[1], d[0]), float(np.linalg.norm(d))
        par = b.get("parent")
        rel = th - abs_rot[par] if par else th
        entry = {"id": name, "parent": par, "rotation": round(rel, 6), "length": round(ln, 4)}
        if not par:
            entry.update({"x": round(float(p0[0]), 3), "y": round(float(p0[1]), 3)})
        bones.append(entry)
        rest_rot[name] = rel
        abs_rot[name] = th
        world[name] = [math.cos(th), math.sin(th), -math.sin(th), math.cos(th), float(p0[0]), float(p0[1])]

    # malha: grade fina nas células com tinta; pesos = regiões borradas (até 2 ossos)
    cell = int(cfg.get("cell", 6))  # lado da célula da malha (px do artboard); vinhetas grandes: 8
    mesh_bones = ["fixo"] + names

    def grid_mesh(got, cell_, rigid=None):
        ox, oy = got[1]
        al = got[2]
        ah_, aw_ = al.shape
        ink = cv2.dilate((al > 0.02).astype(np.uint8), np.ones((5, 5), np.uint8))
        nx, ny = math.ceil(aw_ / cell_), math.ceil(ah_ / cell_)
        idx, verts, tris = {}, [], []

        def vid_(i, j):
            if (i, j) not in idx:
                idx[(i, j)] = len(verts)
                verts.append((min(i * cell_, aw_), min(j * cell_, ah_)))
            return idx[(i, j)]

        for j in range(ny):
            for i in range(nx):
                if ink[j * cell_:(j + 1) * cell_, i * cell_:(i + 1) * cell_].any():
                    q = vid_(i, j), vid_(i + 1, j), vid_(i + 1, j + 1), vid_(i, j + 1)
                    tris += [q[0], q[1], q[2], q[0], q[2], q[3]]
        wts = []
        for px, py in verts:
            X_, Y_ = int(min(AW - 1, px + ox)), int(min(AH - 1, py + oy))
            ws = np.array([m[Y_, X_] for m in infl], float)
            # filho domina o pai onde os dois valem (mão sobre o antebraço)
            for k, n in enumerate(names):
                par = cfg["bones"][n].get("parent")
                if par:
                    ws[names.index(par)] *= 1 - ws[k]
            allw = np.concatenate([[max(0.0, 1 - ws.sum())], ws])
            if rigid is not None and rigid[Y_, X_] > 0.5:
                # dentro do contorno do braço: inteiro nos ossos do braço (sem o fixo esticar a borda)
                aw = np.array([rigid_w[k][Y_, X_] for k in range(len(names))], float)
                for k, n in enumerate(names):
                    par = cfg["bones"][n].get("parent")
                    if par:
                        aw[names.index(par)] *= 1 - aw[k] / max(aw.max(), 1e-9)
                allw = np.concatenate([[0.0], aw])
            top = np.argsort(-allw)[:2]
            tw = allw[top] / max(allw[top].sum(), 1e-9)
            wts += [int(top[0]), round(float(tw[0]), WP), int(top[1]), round(float(tw[1]), WP)]
        if len(verts) > 65535:
            raise SystemExit("malha grande demais para índices de 16 bits; aumente `cell`")
        return {  # sem "uv": o player tira da posição dentro do retângulo da imagem (meshUv)
            "v": [round(c, PR) for px, py in verts for c in (px + ox, py + oy)],
            "tri": tris,
            "w": wts,
            "bones": mesh_bones,
            "bind": [[round(x, 6) for x in world[b]] for b in mesh_bones],
        }

    mesh = grid_mesh(fig_asset, cell)
    verts = mesh["v"][::2]
    tris = mesh["tri"]

    # trocas de rosto (piscar, olhar sorrindo): o Gemini pinta a expressão no repouso (rig.py overlay);
    # recorta só a região do rosto, presa 100% a um osso (gira junto com a cabeça); opacidade animada
    patches: dict = {}
    for pname, pc in cfg.get("patches", {}).items():
        img = RG.load_like(RG.raw_dir(v) / pc["overlay"], a)
        x0, y0, x1, y1 = pc["region"]
        m = np.zeros((h, w), np.float32)
        m[y0:y1, x0:x1] = 1
        m = np.clip(cv2.GaussianBlur(m, (0, 0), pc.get("feather", 10)) * 1.4, 0, 1)
        rgb, al = RR.to_art(img, m, A, (AW, AH), gains, offs)
        if pc.get("cut") == "figure":
            # silhueta do personagem em repouso (a borda cai no contorno escuro e some) + o que mudou fora dela
            # (braço que sai da silhueta, mapa que aparece onde o braço estava). O fundo vem do repouso: a caixa
            # inteira trazia mesa e parede do quadro gerado, com outra cor, balançando junto com o peito
            _, al_d = RR.to_art(img, diff_cut(a, img, pc["region"], pc.get("cut_thresh", 30)), A, (AW, AH), gains, offs)
            pal = np.maximum(al * alpha, al_d)
        else:
            # `free`: a troca cobre a caixa inteira (borda suave), sem o limite da silhueta do personagem em repouso;
            # preciso quando a cabeça sai dessa silhueta (capuz levantado, cabeça abaixada): senão o repouso aparece por baixo
            pal = al if pc.get("free") else al * alpha
        got = doc.asset(out_dir, f"rosto_{pname}", rgb, pal, int(pc.get("quality", Q)), int(pc.get("alpha_quality", AQ)))
        if not got:
            continue
        (px0, py0), (ph_, pw_) = got[1], got[2].shape
        quad = [px0, py0, px0 + pw_, py0, px0 + pw_, py0 + ph_, px0, py0 + ph_]
        patches[pname] = {
            "id": f"rosto_{pname}", "image": got[0], "opacity": 0,
            "mesh": {"v": quad, "uv": [0, 0, 1, 0, 1, 1, 0, 1], "tri": [0, 1, 2, 0, 2, 3],
                     "w": [1, 1, 0, 0] * 4, "bones": ["fixo", pc["bone"]],
                     "bind": [[1, 0, 0, 1, 0, 0], [round(x, 6) for x in world[pc["bone"]]]]},
        }

    # página virando: quadros renderizados aqui, por cima de tudo, com a silhueta das mãos recortada
    flips: list[dict] = []
    front: list[dict] = []
    pf = cfg.get("page_flip")
    if pf:
        for k, (rgb, al) in enumerate(flip_frames(a, pf, int(pf.get("frames", 20)))):
            rgb_art, al_art = RR.to_art(rgb, al, A, (AW, AH), gains, offs)
            got = doc.asset(out_dir, f"pagina{k + 1:02d}", rgb_art, al_art, pf.get("quality", 80))
            if got:
                flips.append({"id": f"pagina{k + 1:02d}", "image": got[0], "opacity": 0})
        print(f"[{vid}] página virando: {len(flips)} quadros")
        # mãos na frente da folha: cópia só das mãos (silhueta exata), com a MESMA malha/ossos da figura,
        # desenhada por cima da página que vira; a mão pode se mexer (afastar) e o recorte vai junto
        if pf.get("occluders"):
            if pf.get("front"):  # contorno traçado como guia; o GrabCut acha a borda de tinta exata
                fm = np.zeros((h, w), np.uint8)
                for poly in pf["front"]:
                    cv2.fillPoly(fm, [np.array(poly, np.int32)], 1)
                hands = refine_cut(a, fm, pf.get("front_band", 14), pf.get("front_cut"))
            else:
                hands = hand_silhouettes(a, [cfg["bones"][b]["region"] for b in pf["occluders"]])
            _, h_al = RR.to_art(a, hands, A, (AW, AH), gains, offs)
            got = doc.asset(out_dir, "maos_frente", rest_art, h_al * alpha)
            if got:
                front.append({"id": "maos_frente", "image": got[0], "opacity": 1,
                              "mesh": grid_mesh(got, cell, rigid=front_rigid)})

    # poses desenhadas (ex.: mão no canto da página para virá-la): do overlay do Gemini só entram a
    # silhueta da mão nova (por cima da folha que vira) e um "tampão" onde a mão estava antes
    pose_cover, pose_hand, pose_rest, pose_front = [], [], [], []
    reach: dict = {}  # pose -> dados do caminho da mão (osso de trilho + osso da mão)
    pose_fade: dict = {}  # pose -> fração da janela de entrada/saída que dura a troca (dissolve)
    for pname, pc in cfg.get("poses", {}).items():
        img = RG.load_like(RG.raw_dir(v) / pc["overlay"], a)
        refine = pc.get("refine")  # recorte guiado: polígono grosso + borda de tinta pelo GrabCut
        hand_polys = pc["hand"] if isinstance(pc["hand"][0][0], (list, tuple)) else [pc["hand"]]
        if refine == "diff":
            # o braço é o que a pose tem a mais que a cena limpa (sem o braço), dentro do contorno grosso;
            # serve onde manga e fundo têm quase a mesma cor e o GrabCut erra
            hand = diff_mask(img, RG.load_like(RG.raw_dir(v) / pc["clean"], a), hand_polys, pc.get("band", 14),
                             pc.get("thr", 26), pc.get("min_part", 1500), pc.get("hand_cut"))
        elif refine:
            pm = np.zeros((h, w), np.uint8)
            for poly in hand_polys:
                cv2.fillPoly(pm, [np.array(poly, np.int32)], 1)
            hand = refine_cut(img, pm, pc.get("band", 14), pc.get("hand_cut"))
        else:
            hand = hand_silhouettes(img, hand_polys)
        # papel que a mão pinça: por cor (creme: R-G pequeno; paper_rg 0 desliga, quando o brilho da pele
        # tem o mesmo tom) e/ou pelo polígono hand_cut
        f_ = img.astype(np.float32)
        paper = ((f_[..., 0] - f_[..., 1]) < pc.get("paper_rg", 62)) & (f_.sum(-1) > 480)
        paper = cv2.morphologyEx(paper.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        hand = hand * (1 - cv2.dilate(paper, np.ones((5, 5), np.uint8)).astype(np.float32))
        # fica a mão (e os dedos curvados sob a folha); cai o que sobrou solto do papel
        if not refine:
            hb = (hand > 0.5).astype(np.uint8)
            n_, lab, stats, _ = cv2.connectedComponentsWithStats(hb)
            hb = np.isin(lab, [k for k in range(1, n_) if stats[k, cv2.CC_STAT_AREA] >= pc.get("min_part", 400)]).astype(np.uint8)
            hb = cv2.morphologyEx(hb, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
            for poly in pc.get("hand_cut", []):
                cv2.fillPoly(hb, [np.array(poly, np.int32)], 0)
            hand = np.clip(cv2.GaussianBlur(hb.astype(np.float32), (0, 0), 1.0), 0, 1)
        # tampão: a pose SEM a mão (furo da mão preenchido), sobre a mão e o antebraço antigos inteiros
        old_ = np.zeros((h, w), np.uint8)
        for poly in [*([cfg["bones"][pc["cover"]]["region"]] if pc.get("cover") else []), *pc.get("cover_extra", [])]:
            cv2.fillPoly(old_, [np.array(poly, np.int32)], 1)
        old_ = cv2.dilate(old_, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))).astype(np.float32)
        cover = np.clip(cv2.GaussianBlur(old_, (0, 0), 5), 0, 1)
        if pc.get("clean"):  # cena em repouso SEM a mão livre (Gemini): página plana, sem a folha levantada
            holed = RG.load_like(RG.raw_dir(v) / pc["clean"], a)
        else:
            holed = cv2.inpaint(img, (cv2.dilate((hand > 0.2).astype(np.uint8), np.ones((9, 9), np.uint8)) * 255),
                                9, cv2.INPAINT_TELEA)
        for lst, nm, src, mk in ((pose_cover, f"pose_{pname}_tampa", holed, cover),
                                 (pose_hand, f"pose_{pname}_mao", img, hand)):
            rgb_art, al_art = RR.to_art(src, mk, A, (AW, AH), gains, offs)
            # a máscara da extração limita o alcance dos gestos ao redor do personagem em repouso: braço
            # esticado longe dele (`free`) usa só o recorte da própria pose
            free = lst is pose_hand and pc.get("free")
            parts = [(nm, al_art if free else al_art * alpha, "up")]
            if lst is pose_hand and pc.get("chain"):
                ch_ = pc["chain"]
                P_ = [RR.pt(A, q) for q in ch_["pts"]]
                lens_ = [float(np.linalg.norm(P_[k_ + 1] - P_[k_])) for k_ in range(3)]
                cum_ = [0.0, lens_[0], lens_[0] + lens_[1], sum(lens_)]
                yy, xx = np.mgrid[0:AH, 0:AW]
                XY = np.stack([xx, yy], -1).astype(np.float32)
                dmin, s_near, k_near = None, None, None
                for k_ in range(3):
                    ab_ = (P_[k_ + 1] - P_[k_]).astype(np.float32)
                    t_ = ((XY - P_[k_].astype(np.float32)) @ ab_) / float(ab_ @ ab_)
                    tc_ = np.clip(t_, 0, 1)
                    dist_ = np.linalg.norm(XY - (P_[k_].astype(np.float32) + tc_[..., None] * ab_), axis=-1)
                    s_k = cum_[k_] + (t_ if k_ in (0, 2) else tc_) * lens_[k_]
                    if k_ == 0:
                        dmin, s_near, k_near = dist_, s_k, np.zeros(dist_.shape, np.int8)
                    else:
                        closer = dist_ < dmin
                        s_near = np.where(closer, s_k, s_near)
                        k_near = np.where(closer, k_, k_near)
                        dmin = np.minimum(dmin, dist_)
                f0_, f1_ = [f * float(np.hypot(A[0, 0], A[1, 0])) for f in ch_.get("root_fade", [20, 50])]
                u_ = np.clip((np.where(k_near == 0, s_near, 1e6) + f0_) / (f0_ + f1_), 0, 1).astype(np.float32)
                ramp_ = u_ * u_ * (3 - 2 * u_)  # a raiz some no corpo: o braço "nasce" do ombro
                base_al = (al_art if free else al_art * alpha) * ramp_
                if ch_.get("emerge"):
                    # antebraço+mão numa camada à parte (nascem do cotovelo, crescendo); braço noutra; 3 px de sobreposição
                    parts = [(nm, base_al * (s_near <= cum_[1] + 3), "up"),
                             (f"pose_{pname}_fh", base_al * (s_near >= cum_[1] - 3), "fh")]
                else:
                    parts = [(nm, base_al, "up")]
            for nm_, al_, part_ in parts:
                got = doc.asset(out_dir, nm_, rgb_art, al_, Q, AQ)
                if got:
                    lst.append({"id": nm_, "image": got[0], "opacity": 0, "pose": pname, "got": got, "part": part_})
        # tampão preso a um osso do corpo (acompanha a respiração/inclinação, em vez de ficar parado)
        cb = pc.get("cover_bone")
        if cb and pose_cover and pose_cover[-1]["pose"] == pname:
            cd = pose_cover[-1]
            (cx0, cy0), cal = cd["got"][1], cd["got"][2]
            chh, cww = cal.shape
            cd["mesh"] = {"v": [cx0, cy0, cx0 + cww, cy0, cx0 + cww, cy0 + chh, cx0, cy0 + chh],
                          "tri": [0, 1, 2, 0, 2, 3], "w": [1, 1, 0, 0] * 4, "bones": ["fixo", cb],
                          "bind": [[1, 0, 0, 1, 0, 0], [round(x, 6) for x in world[cb]]]}
        ch = pc.get("chain")
        rc = pc.get("reach")
        pose_fade[pname] = (rc or {}).get("fade", pc.get("fade", 1.0))
        if not (ch or rc) or not pose_hand or pose_hand[-1]["pose"] != pname:
            continue
        hds = [d for d in pose_hand if d["pose"] == pname]  # braço (e antebraço+mão, se `emerge`)
        hd = hds[0]
        cellp = int(pc.get("cell", 5))  # células da malha do braço (px do artboard)

        def grid_of(got):
            (gx0, gy0), gal = got[1], got[2]
            gh, gw = gal.shape
            gidx, vs, trs = {}, [], []
            gink = cv2.dilate((gal > 0.02).astype(np.uint8), np.ones((5, 5), np.uint8))

            def gv(i, j):
                if (i, j) not in gidx:
                    gidx[(i, j)] = len(vs)
                    vs.append((min(i * cellp, gw) + gx0, min(j * cellp, gh) + gy0))
                return gidx[(i, j)]

            for j in range(math.ceil(gh / cellp)):
                for i in range(math.ceil(gw / cellp)):
                    if gink[j * cellp:(j + 1) * cellp, i * cellp:(i + 1) * cellp].any():
                        q = gv(i, j), gv(i + 1, j), gv(i + 1, j + 1), gv(i, j + 1)
                        trs += [q[0], q[1], q[2], q[0], q[2], q[3]]
            return np.array(vs, np.float64), trs

        vpos, htris = grid_of(hd["got"])

        if ch:
            # braço de verdade: ombro (preso ao corpo) -> braço -> antebraço -> mão. Cada segmento gira em volta
            # da junta do anterior e chega um pouco depois (arrasto). Duas camadas presas aos MESMOS ossos: o braço
            # do repouso (desenho original) e o da pose; trocam no meio da subida, em movimento (sem dissolve parado)
            sc_ = float(np.hypot(A[0, 0], A[1, 0]))
            P = [RR.pt(A, q) for q in ch["pts"]]  # ombro, cotovelo, pulso, ponta (pose final)
            R0 = [RR.pt(A, q) for q in ch["rest"]]  # o mesmo braço pendurado, no repouso
            R0[0] = P[0].copy()
            ang = lambda a_, b_: math.atan2(b_[1] - a_[1], b_[0] - a_[0])  # noqa: E731
            fin = [ang(P[k], P[k + 1]) for k in range(3)]
            dk = []
            for k in range(3):
                d = ang(R0[k], R0[k + 1]) - fin[k]
                d = (d + math.pi) % (2 * math.pi) - math.pi  # menor caminho; `turn` escolhe o outro lado
                dk.append(d + math.radians(ch.get("turn", [0, 0, 0])[k]))
            lens_f = [float(np.linalg.norm(P[k + 1] - P[k])) for k in range(3)]
            lens_r = [float(np.linalg.norm(R0[k + 1] - R0[k])) for k in range(3)]
            anchor = ch["anchor"]
            N = RR.pt(A, cfg["bones"][anchor]["tip"])
            om_abs = ang(N, P[0])
            ombro = f"ombro_{pname}"
            ids = [f"u_{pname}", f"f_{pname}", f"m_{pname}"]
            bones.append({"id": ombro, "parent": anchor, "rotation": round(om_abs - abs_rot[anchor], 6),
                          "length": round(float(np.linalg.norm(P[0] - N)), 4)})
            # o braço (1º segmento) muda de comprimento; antebraço e mão mudam de ESCALA (crescem do cotovelo, como a
            # perspectiva abrindo quando o braço sai de trás do corpo). No repouso o esqueleto casa com o desenho:
            # comprimento efetivo de cada segmento = o do braço pendurado (`rest`)
            sc0 = [1.0, max(0.05, lens_r[1] / lens_f[1])]
            sc0.append(max(0.05, (lens_r[2] / lens_f[2]) / sc0[1]))  # relativa ao antebraço
            cum_sc = [1.0, sc0[1], sc0[1] * sc0[2]]
            prev = om_abs
            for k in range(3):
                start = fin[k] + dk[k]
                ent = {"id": ids[k], "parent": ombro if k == 0 else ids[k - 1],
                       "rotation": round(start - prev, 6), "length": round(lens_r[0] if k == 0 else lens_f[k], 4)}
                if k:
                    ent["scale"] = round(sc0[k], 5)
                bones.append(ent)
                prev = start
            mb = [anchor] + ids
            bind_pose = [world[anchor]] + [[math.cos(fin[k]), math.sin(fin[k]), -math.sin(fin[k]), math.cos(fin[k]),
                                            float(P[k][0]), float(P[k][1])] for k in range(3)]
            bind_rest = [world[anchor]] + [[cum_sc[k] * math.cos(fin[k] + dk[k]), cum_sc[k] * math.sin(fin[k] + dk[k]),
                                            -cum_sc[k] * math.sin(fin[k] + dk[k]), cum_sc[k] * math.cos(fin[k] + dk[k]),
                                            float(R0[k][0]), float(R0[k][1])] for k in range(3)]
            bl = [b * sc_ for b in ch.get("blend", [70, 50, 40])]

            def chain_weights(vp, pts):
                lens = [float(np.linalg.norm(pts[k + 1] - pts[k])) for k in range(3)]
                cum = [0.0, lens[0], lens[0] + lens[1], sum(lens)]
                bS, bE, bW = bl
                # segmento curto (braço encolhido no repouso): a mistura diminui junto, sem sobrepor as juntas
                fac = min(1.0, 0.98 * lens[0] / (bS + bE), 0.98 * lens[1] / (bE + bW))
                bS, bE, bW = bS * fac, bE * fac, bW * fac
                out = []
                for q in vp:
                    best = None
                    for k in range(3):
                        ab = pts[k + 1] - pts[k]
                        tt = float(np.dot(q - pts[k], ab) / np.dot(ab, ab))
                        tc = min(1.0, max(0.0, tt))
                        dist = float(np.linalg.norm(q - (pts[k] + tc * ab)))
                        if best is None or dist < best[0]:
                            best = (dist, cum[k] + (tt if k in (0, 2) else tc) * lens[k])
                    sa = best[1]
                    A_, B_, C_ = smooth(sa, 0, bS), smooth(sa, cum[1] - bE, cum[1] + bE), smooth(sa, cum[2] - bW, cum[2] + bW)
                    allw = np.array([1 - A_, A_ * (1 - B_), B_ * (1 - C_), C_])
                    top = np.argsort(-allw)[:2]
                    tw = allw[top] / max(allw[top].sum(), 1e-9)
                    out += [int(top[0]), round(float(tw[0]), WP), int(top[1]), round(float(tw[1]), WP)]
                return out

            for hx_ in hds:
                vx_, tx_ = grid_of(hx_["got"])
                hx_["mesh"] = {"v": [round(c, PR) for c in vx_.reshape(-1)], "tri": tx_,
                               "w": chain_weights(vx_, P), "bones": mb,
                               "bind": [[round(x, 6) for x in b] for b in bind_pose]}
            # braço do repouso (diferença entre o repouso e a cena limpa), com a mesma cadeia
            clean_img = RG.load_like(RG.raw_dir(v) / pc["clean"], a)
            rest_polys = pc.get("rest_poly", pc.get("cover_extra", []))
            if pc.get("rest_mode") == "refine":  # braço e fundo de cores bem diferentes, braço e corpo parecidos
                pm_r = np.zeros((h, w), np.uint8)
                for poly in rest_polys:
                    cv2.fillPoly(pm_r, [np.array(poly, np.int32)], 1)
                rest_mask = refine_cut(a, pm_r, pc.get("rest_band", 10), pc.get("rest_cut"))
            else:
                rest_mask = diff_mask(a, clean_img, rest_polys, pc.get("band", 14), pc.get("thr", 26),
                                      pc.get("min_part", 1500), pc.get("rest_cut"))
            rgb_r, al_r = RR.to_art(a, rest_mask, A, (AW, AH), gains, offs)
            got_r = doc.asset(out_dir, f"pose_{pname}_rest", rgb_r, al_r, Q, AQ)
            vr, tr_r = grid_of(got_r)
            pose_rest.append({"id": f"pose_{pname}_rest", "image": got_r[0], "opacity": 0, "pose": pname,
                              "mesh": {"v": [round(c, PR) for c in vr.reshape(-1)], "tri": tr_r,
                                       "w": chain_weights(vr, R0), "bones": mb,
                                       "bind": [[round(x, 6) for x in b] for b in bind_rest]}})
            # oclusores: pedaços do desenho em repouso (barba, braço da frente) por cima do braço que se move, presos a
            # um osso do corpo; o braço passa POR TRÁS deles (ex.: o braço de trás do guerreiro sai de trás da barba)
            for oi, oc in enumerate(pc.get("front", [])):
                om = np.zeros((h, w), np.uint8)
                cv2.fillPoly(om, [np.array(oc["poly"], np.int32)], 1)
                omask = refine_cut(a, om, oc.get("band", 8)) if oc.get("refine", True) else                     np.clip(cv2.GaussianBlur(om.astype(np.float32), (0, 0), 1.2), 0, 1)
                if oc.get("cut"):  # tira do oclusor o próprio braço que se move (senão fica uma cópia dele parada)
                    cm = np.zeros((h, w), np.uint8)
                    for poly in oc["cut"]:
                        cv2.fillPoly(cm, [np.array(poly, np.int32)], 1)
                    omask = omask * (1 - np.clip(cv2.GaussianBlur(cm.astype(np.float32), (0, 0), 2.0), 0, 1))
                rgb_o, al_o = RR.to_art(a, omask, A, (AW, AH), gains, offs)
                got_o = doc.asset(out_dir, f"pose_{pname}_frente{oi}", rgb_o, al_o, Q, AQ)
                if got_o:
                    (qx0, qy0), qal = got_o[1], got_o[2]
                    qh, qw = qal.shape
                    pose_front.append({"id": f"pose_{pname}_frente{oi}", "image": got_o[0], "opacity": 0, "pose": pname,
                                       "mesh": {"v": [qx0, qy0, qx0 + qw, qy0, qx0 + qw, qy0 + qh, qx0, qy0 + qh],
                                                "tri": [0, 1, 2, 0, 2, 3], "w": [1, 1, 0, 0] * 4, "bones": ["fixo", oc["bone"]],
                                                "bind": [[1, 0, 0, 1, 0, 0], [round(x, 6) for x in world[oc["bone"]]]]}})
            reach[pname] = {"chain": {"ids": ids, "om_abs": om_abs, "fin": fin, "dk": dk, "cfg": ch,
                                      "lens_r": lens_r, "lens_f": lens_f, "sc0": sc0}, "fade": 1.0}
            print(f"[{vid}] pose {pname}: braço de 3 segmentos ({len(vpos)} + {len(vr)} vértices), giros "
                  f"{[round(math.degrees(d)) for d in dk]}°")
            continue

        # a mão VAI até o canto: malha da pose presa à manga (osso fixo) e à mão (osso que anda por um
        # trilho: raiz parada no ponto final, comprimento/ângulo animados = deslocamento da mão)
        c_ = RR.pt(A, rc["cuff"])
        w_ = RR.pt(A, rc["wrist"])
        h1 = RR.pt(A, rc["to"])
        axis = w_ - c_
        hw = []
        for q in vpos:
            u = float(np.dot(q - c_, axis) / np.dot(axis, axis))
            u = min(1.0, max(0.0, u))
            wb = u * u * (3 - 2 * u)  # manga parada, punho/mão inteiros no osso da mão
            hw += [1, round(wb, 4), 0, round(1 - wb, 4)]
        trail, hbone = f"trilho_{pname}", f"mao_{pname}"
        # repouso = mão no começo do caminho (invisível); a ligação da malha é a pose final (deslocamento 0)
        d0 = RR.pt(A, rc["from"]) - h1
        th0 = math.atan2(d0[1], d0[0])
        bones.append({"id": trail, "parent": None, "x": round(float(h1[0]), 3), "y": round(float(h1[1]), 3),
                      "rotation": round(th0, 5), "length": round(float(np.linalg.norm(d0)), 2)})
        bones.append({"id": hbone, "parent": trail,
                      "rotation": round(math.radians(rc.get("turn", 0)) - th0, 5), "length": 1.0})
        world[hbone] = [1, 0, 0, 1, float(h1[0]), float(h1[1])]
        hd["mesh"] = {
            "v": [round(c, 2) for c in vpos.reshape(-1)],
            "tri": htris, "w": hw, "bones": ["fixo", hbone],
            "bind": [[1, 0, 0, 1, 0, 0], [round(x, 6) for x in world[hbone]]],
        }
        reach[pname] = {"trail": trail, "hand": hbone, "from": RR.pt(A, rc["from"]) - h1,
                        "turn": math.radians(rc.get("turn", 0)),
                        "lift": rc.get("lift", 30) * float(np.hypot(A[0, 0], A[1, 0])),
                        "fade": rc.get("fade", 0.3)}
        print(f"[{vid}] pose {pname}: mão com {len(vpos)} vértices, anda {np.linalg.norm(reach[pname]['from']):.0f} px")

    # animações procedurais em cima do andamento
    beat_s = 60.0 / cfg["bpm"]
    beat_f = beat_s * FPS
    if abs(beat_f - round(beat_f)) > 1e-6:
        raise SystemExit(f"bpm {cfg['bpm']}: um tempo precisa ter um número inteiro de quadros a {FPS} fps")
    beat_f = int(round(beat_f))
    anims = []
    for an in cfg["anims"]:
        frames = an["beats"] * beat_f
        tracks: dict = {}
        periods: dict = {}
        looks = an.get("looks", [])  # [{bone, angle, from, to}]: olha para cima e volta (em tempos)
        for bone, mo in cfg["motions"].items():
            mo = {**mo, "_beat_s": beat_s}
            looking = any(lk["bone"] == bone or bone in lk.get("quiet", []) for lk in looks)
            # dedilhar/bater o pé/rabiscar repetem a cada tempo: um tempo só, repetido pelo player (periods)
            if mo["kind"] in ("strum", "tap", "scribble") and not mo.get("sway") and not looking:
                keys = [[f, round(rest_rot[bone] + math.radians(motion_value(mo, f / beat_f)), 5)]
                        for f in list(range(0, beat_f, STEP)) + [beat_f]]
                tracks[bone] = {"rotation": keys}
                periods[bone] = beat_f
                continue
            # movimentos lentos (cabeça, troca de acorde): menos chaves; rápidos parados por `quiet`: todas
            shaking = any(lk["bone"] == bone and lk.get("shake") for lk in looks)
            step = STEP if mo["kind"] in ("strum", "tap", "scribble", "keys", "talk") or shaking else 2 * STEP
            keys = []
            talk_sc = []  # barba que desce falando (escala a partir da boca)
            for f in list(range(0, frames, step)) + [frames]:
                beat = f / beat_f
                envs = []
                for lk in looks:
                    envs.append((lk, look_env(lk, beat, beat_s)))
                if mo["kind"] == "talk":  # um olhar com `talk` faz o personagem falar durante o gesto
                    gate = max([env for lk, env in envs if lk["bone"] == bone and lk.get("talk")] + [0.0])
                    opening = talk_open(mo, beat, beat_s, gate)
                    off = mo.get("amp", 0.0) * opening
                else:
                    off = motion_value(mo, beat)
                    opening = 0.0
                hush = 1.0
                for lk, env in envs:
                    if bone in lk.get("quiet", []):  # para o que estava fazendo enquanto olha
                        hush *= 1 - min(1.0, env * lk.get("quiet_gain", 1.6))
                off *= hush
                talk_sc.append([f, round(1 + mo.get("talk_scale", 0.0) * opening * hush, 5)])
                for lk, env in envs:
                    if lk["bone"] == bone and not lk.get("talk"):
                        off += lk.get("angle", 0) * env
                        if lk.get("shake"):  # sacudida de risada: os ombros pulam no ritmo, só enquanto o olhar dura
                            sh = lk["shake"]
                            off += sh["amp"] * env * math.sin(2 * math.pi * sh["hz"] * beat * beat_s)
                keys.append([f, round(rest_rot[bone] + math.radians(off), 5)])
            tracks[bone] = {"rotation": keys}
            if mo.get("talk_scale"):
                tracks[bone]["scale"] = talk_sc
            lk_sc = [lk for lk in looks if lk["bone"] == bone and lk.get("scale")]
            if mo.get("breathe") or lk_sc:
                # peito expandindo e voltando; `looks[].scale`: crescer um pouco em volta da origem (ficar na ponta dos pés)
                pb = mo.get("breathe_period", mo.get("period", 4))
                sk = []
                for f, _ in keys:
                    br = mo.get("breathe", 0) * (1 - math.cos(2 * math.pi * f / beat_f / pb)) / 2
                    for lk in looks:  # `quiet` pausa a respiração também (uma sequência pintada por cima precisa do corpo parado)
                        if bone in lk.get("quiet", []):
                            br *= 1 - min(1.0, look_env(lk, f / beat_f, beat_s) * lk.get("quiet_gain", 1.6))
                    val = 1 + br
                    for lk in lk_sc:
                        u = min(1.0, max(0.0, (f / beat_f - lk["from"]) / (lk["to"] - lk["from"])))
                        val += (lk["scale"] - 1) * math.sin(math.pi * u) ** 2
                    sk.append([f, round(val, 5)])
                tracks[bone]["scale"] = sk
        patch_looks = [x for lk in looks for x in (expand_seq(lk) if lk.get("seq") else [lk])]
        for pname in patches:  # opacidade: piscadas nos tempos dados + olhares que usam este rosto
            keys = {0: 0.0, frames: 0.0}
            if pname == an.get("blink_patch", "blink"):
                for b in an.get("blinks", []):  # fecha ~70 ms, segura ~50 ms, abre ~100 ms
                    f0 = int(round(b * beat_f))
                    keys.update({f0 - 1: 0.0, f0 + 4: 1.0, f0 + 7: 1.0, f0 + 13: 0.0})
            for lk in patch_looks:
                if lk.get("patch") == pname and lk.get("patch_ramp"):  # [sobe de, sobe até, desce de, desce até] em tempos
                    r0, r1, r2, r3 = [x * beat_f for x in lk["patch_ramp"]]
                    for f in range(0, frames + 1):
                        e = 0.0 if f <= r0 or f >= r3 else (f - r0) / (r1 - r0) if f < r1 else 1.0 if f <= r2 else (r3 - f) / (r3 - r2)
                        keys[f] = max(keys.get(f, 0.0), round(e if lk.get("linear") else e * e * (3 - 2 * e), 4))
                elif lk.get("patch") == pname:
                    for f in range(0, frames + 1, STEP):
                        u = min(1.0, max(0.0, (f / beat_f - lk["from"]) / (lk["to"] - lk["from"])))
                        env = math.sin(math.pi * u) ** 2
                        keys[f] = max(keys.get(f, 0.0), round(min(1.0, env * 2.2), 4))
            tracks[patches[pname]["id"]] = {"opacity": [[f, keys[f]] for f in sorted(keys)]}
        for k, fl in enumerate(flips):  # um quadro da página por vez (troca seca de 1 quadro)
            keys = [[0, 0.0], [frames, 0.0]]
            if an.get("flip"):
                f0, f1 = an["flip"]["from"] * beat_f, an["flip"]["to"] * beat_f
                a0 = int(round(f0 + (f1 - f0) * k / len(flips)))
                a1 = int(round(f0 + (f1 - f0) * (k + 1) / len(flips)))
                keys = [[0, 0.0], [a0 - 1, 0.0], [a0, 1.0], [max(a0, a1 - 1), 1.0], [max(a0 + 1, a1), 0.0], [frames, 0.0]]
            tracks[fl["id"]] = {"opacity": keys}
        ps = an.get("pose")
        for d in pose_cover + pose_hand + pose_front:  # a mão vai até a pose (aparece no começo do caminho) e volta
            keys = [[0, 0.0], [frames, 0.0]]
            if ps and ps["name"] == d["pose"]:
                (i0, i1), (o0, o1) = ps["in"], ps["out"]
                fd = pose_fade.get(d["pose"], 1.0)
                if "chain" in reach.get(d["pose"], {}):
                    continue  # braço de 3 segmentos: as janelas saem do bloco da cadeia (troca seca + mistura em movimento)
                keys = [[0, 0.0]] + [[int(round(b * beat_f)), val] for b, val in
                                     ((i0, 0.0), (i0 + (i1 - i0) * fd, 1.0),
                                      (o1 - (o1 - o0) * fd, 1.0), (o1, 0.0))] + [[frames, 0.0]]
            tracks[d["id"]] = {"opacity": keys}
        if ps and ps["name"] in reach and "chain" in reach[ps["name"]]:
            cr = reach[ps["name"]]["chain"]
            c_ = cr["cfg"]
            (i0, i1), (o0, o1) = ps["in"], ps["out"]
            ts, T = i0 * beat_s, (i1 - i0) * beat_s  # começa a levantar / duração nominal
            tr, T2 = o0 * beat_s, (o1 - o0) * beat_s  # começa a baixar / duração nominal
            zr, zo = c_.get("zeta", 0.75), c_.get("zeta_out", 0.6)
            wr = math.pi / (0.9 * T) / math.sqrt(1 - zr * zr)  # primeiro pico em ~90% da duração
            # volta: subamortecida balança (como a subida); crítica (zeta >= 1) assenta na janela, sem passar do ponto
            wo = 5.8 / T2 if zo >= 1 else math.pi / (0.9 * T2) / math.sqrt(1 - zo * zo)
            lead, ant = c_.get("lead", 0.2), c_.get("anticipation", 0.05)
            lag, trem = c_.get("lag", 0.07), math.radians(c_.get("tremor", 0.6))
            lag_out = c_.get("lag_out", lag)  # arrasto entre segmentos na VOLTA (menor: o antebraço assenta junto, sem a ponta sobrando)
            t_end = tr + T2 + (0.25 if zo >= 1 else 1.0)  # daqui em diante a mola já assentou: volta exatamente ao repouso

            def prog(t: float, k: int = 0) -> float:
                """Avanço (0 = pendurado, 1 = apontando) do segmento k: chega `lag` s depois do anterior na subida e
                solta `lag_out` s depois dele na volta."""
                ts_k, tr_k = ts + k * lag, tr + k * lag_out
                up_k = spring_step(tr_k - ts_k, zr, wr)
                if t < ts_k:  # recuo: o braço vai um pouco para trás antes de levantar
                    u = (t - (ts_k - lead)) / lead
                    return -ant * math.sin(math.pi * u) if 0 <= u <= 1 else 0.0
                if t < tr_k:
                    return spring_step(t - ts_k, zr, wr)
                p_ = up_k * (1 - spring_step(t - tr_k, zo, wo))  # solta: cai com peso e balança até assentar
                return p_ * (1 - smooth(t, t_end - (0.2 if zo >= 1 else 0.7), t_end))

            morph = c_.get("morph", [0.2, 0.5])  # progresso em que o braço do repouso vira o da pose (subida)
            morph_out = c_.get("morph_out", morph)  # idem na volta: mais curta = menos tempo com dois braços sobrepostos
            fon, foff = int(round((ts - lead) * FPS)), int(round(t_end * FPS))
            fs = sorted(set(list(range(0, frames, STEP)) + [frames, fon, foff]))
            ab = [[], [], []]
            ln = [[], [], []]
            cw, fh_op = [], []
            # troca por TEMPO na volta (opcional): quando o avanço do braço cai abaixo de `swap_at`, o braço da pose vira o
            # do repouso em `swap_s` segundos. Por progresso a mistura dura demais (a descida assenta devagar) e o braço
            # fica translúcido; por tempo ele é um braço inteiro até quase pendurado e a troca é um piscar
            swap_at, swap_s = c_.get("swap_at"), c_.get("swap_s", 0.08)
            t_sw = None
            if swap_at is not None:
                tt = tr
                while tt < t_end and prog(tt) > swap_at:
                    tt += 1 / FPS
                t_sw = tt
            for f in fs:
                t = f / FPS
                hold = smooth(prog(t), 0.9, 1.0)
                for k in range(3):
                    a_k = cr["fin"][k] + cr["dk"][k] * (1 - prog(t, k))
                    a_k += trem * hold * math.sin(2 * math.pi * (0.7 + 0.45 * k) * t + 1.3 * k)  # segurar vivo
                    ab[k].append(a_k)
                    pl = min(1.0, max(0.0, prog(t, k)))
                    if k == 0:
                        ln[k].append(cr["lens_r"][0] + (cr["lens_f"][0] - cr["lens_r"][0]) * pl)
                    else:
                        # na volta o antebraço encolhe mais cedo (pl^shrink_out): senão fica maior que o do repouso (a
                        # "lâmina" que sobra para fora do corpo) enquanto o braço ainda assenta
                        plk = pl ** c_.get("shrink_out", 1.0) if t >= tr + k * lag_out else pl
                        ln[k].append(cr["sc0"][k] + (1 - cr["sc0"][k]) * plk)
                p0 = min(1.0, max(0.0, prog(t)))
                pf = min(1.0, max(0.0, prog(t, 1)))
                if t_sw is not None and t >= tr:
                    cw.append(1 - smooth(t, t_sw, t_sw + swap_s))
                    # o antebraço some um pouco antes (entra atrás do corpo), o braço logo depois
                    fh_op.append(1 - smooth(t, t_sw - c_.get("fh_early", 0.1), t_sw + swap_s * 0.6))
                    continue
                cw.append(smooth(p0, *(morph if t < tr else morph_out)))
                # entra cedo na subida; na volta some junto com a troca para o braço do repouso (sem mão fantasma)
                fh_op.append(smooth(pf, 0.0, c_.get("fh_in", 0.2)) if t < tr else smooth(pf, *c_.get("fh_out", [0.12, 0.42])))
            prev_abs = [cr["om_abs"]] * len(fs)
            for k in range(3):
                tracks[cr["ids"][k]] = {"rotation": [[f, round(a - pa, 5)] for f, a, pa in zip(fs, ab[k], prev_abs)]}
                tracks[cr["ids"][k]]["length" if k == 0 else "scale"] = [[f, round(x, 4)] for f, x in zip(fs, ln[k])]
                prev_abs = ab[k]

            def window(vals):  # liga seco no começo do recuo e desliga seco quando assenta: o braço do repouso é
                keys = {0: 0.0, frames: 0.0}  # idêntico ao que o tampão esconde, então a troca não aparece
                keys[max(0, fon - 1)] = 0.0
                keys[min(frames, foff + 1)] = 0.0
                for f, v_ in zip(fs, vals):
                    if fon <= f <= foff:
                        keys[f] = round(v_, 4)
                return [[f, keys[f]] for f in sorted(keys)]

            name = ps["name"]
            for d in pose_cover + pose_front:
                if d["pose"] == name:
                    tracks[d["id"]] = {"opacity": window([1.0] * len(fs))}
            for d in pose_rest:
                if d["pose"] == name:
                    tracks[d["id"]] = {"opacity": window([1 - c for c in cw])}
            for d in pose_hand:
                if d["pose"] == name:
                    tracks[d["id"]] = {"opacity": window(fh_op if d.get("part") == "fh" else cw)}
        elif ps and ps["name"] in reach:
            rc = reach[ps["name"]]
            (i0, i1), (o0, o1) = [[b * beat_f for b in ab] for ab in (ps["in"], ps["out"])]
            fs = sorted(set(list(range(0, frames, STEP)) + [frames] +
                            [int(round(x)) for x in (i0, i1, o0, o1)]))
            ths, lns, rots, scs = [], [], [], []
            for f in fs:
                if f <= i0 or f >= o1:
                    e = 0.0
                elif f < i1:
                    e = (f - i0) / (i1 - i0)
                elif f <= o0:
                    e = 1.0
                else:
                    e = 1 - (f - o0) / (o1 - o0)
                e = e * e * (3 - 2 * e)  # parte devagar, acelera, assenta devagar
                d_ = rc["from"] * (1 - e) + np.array([0.0, -rc["lift"] * math.sin(math.pi * e)])
                ths.append(math.atan2(d_[1], d_[0]) if np.linalg.norm(d_) > 1e-3 else (ths[-1] if ths else 0.0))
                lns.append(float(np.linalg.norm(d_)))
                rots.append(rc["turn"] * (1 - e))
                scs.append(1 + 0.04 * math.sin(math.pi * e))  # sobe um pouco (mais perto de quem olha)
            ths = list(np.unwrap(ths))  # começa no ângulo de repouso do osso (o mesmo atan2)
            tracks[rc["trail"]] = {"rotation": [[f, round(t, 5)] for f, t in zip(fs, ths)],
                                   "length": [[f, round(ln, 2)] for f, ln in zip(fs, lns)]}
            tracks[rc["hand"]] = {"rotation": [[f, round(r - t, 5)] for f, r, t in zip(fs, rots, ths)],
                                  "scale": [[f, round(s, 4)] for f, s in zip(fs, scs)]}
        tk = float(cfg.get("thin", 1.0))  # tolerância das chaves tiradas (x padrão): maior = JSON menor
        tracks = {o: {p: thin(k, THIN_TOL[p] * tk) for p, k in props.items()} for o, props in tracks.items()}
        entry = {"name": f"gesto_{an['name']}", "frames": frames, "weight": an.get("weight", 1), "tracks": tracks}
        for key_ in ("weightBy",):
            if an.get(key_):
                entry[key_] = an[key_]
        if an.get("effects"):  # estado entre trechos (ex.: linhas escritas desde a última página)
            entry["effects"] = [{**{k: e[k] for k in ("var", "add", "to") if k in e},
                                 "from": int(round(e["from"] * beat_f)), "until": int(round(e["until"] * beat_f))}
                                for e in an["effects"]]
        if periods:
            entry["periods"] = periods
        anims.append(entry)
        print(f"[{vid}] {an['name']}: {an['beats']} tempos, {frames / FPS:.1f} s")

    # a pose de "parado" (antes do primeiro tempo) tem que casar com o quadro 0 dos loops
    for b in bones:
        if b["id"] in cfg["motions"]:
            b["rotation"] = round(rest_rot[b["id"]] + math.radians(motion_value(cfg["motions"][b["id"]], 0.0)), 5)
    puppet = {
        "size": [AW, AH],
        "fps": FPS,
        "images": doc.images,
        "bones": bones,
        "draw": [
            {"id": "base", "image": base_asset[0], "opacity": 1},
            {"id": "figura", "image": fig_asset[0], "opacity": 1, "mesh": mesh},
            *patches.values(),
            *[{k: d[k] for k in ("id", "image", "opacity", "mesh") if k in d} for d in pose_cover],
            *flips,
            *front,
            *[{k: d[k] for k in ("id", "image", "opacity", "mesh") if k in d} for d in pose_rest],
            *[{k: d[k] for k in ("id", "image", "opacity", "mesh") if k in d} for d in pose_hand],
            *[{k: d[k] for k in ("id", "image", "opacity", "mesh") if k in d} for d in pose_front],
            *mouths,
        ],
        "anims": anims,
        "idleMs": cfg.get("idleMs", [300, 600]),
        "weights": {"idle": 0, "gesture": 1},
    }
    if mcfg:  # o site manda a abertura da boca (0..1) por este parâmetro
        puppet.setdefault("params", {})[mcfg["param"]] = {"default": 0, "ease": mcfg.get("ease", 0.05)}
    if cfg.get("amp"):  # intensidade: a rotação animada se afasta da neutra (rest_rot) at0..at1 vezes
        am = cfg["amp"]
        puppet["ampBy"] = {"param": am["param"], "at0": am["at0"], "at1": am["at1"],
                           "rest": {b: round(rest_rot[b], 5) for b in cfg["motions"] if b in rest_rot}}
        if am.get("at0By"):  # ossos com outro at0 (ex.: o pé parado enquanto não canta)
            puppet["ampBy"]["at0By"] = am["at0By"]
        puppet.setdefault("params", {})[am["param"]] = {"default": 0, "ease": am.get("ease", 1.0)}
    if cfg.get("vars"):  # variáveis de estado (sem camadas): só pesam no sorteio dos trechos
        puppet["vars"] = {k: {"max": vv["max"], "layers": []} for k, vv in cfg["vars"].items()}
    if cfg.get("music"):  # o site toca as notas no tempo do gesto (GuildPuppetCanvas -> cue)
        puppet["music"] = arrange(cfg["music"], cfg["bpm"])
        if any(an["beats"] % puppet["music"]["length"] for an in cfg["anims"]):
            raise SystemExit("cada trecho precisa durar um múltiplo da música (senão ela corta no meio)")
    (out_dir / "puppet.json").write_text(json.dumps(puppet, separators=(",", ":")), encoding="utf-8")
    kb = sum(p.stat().st_size for p in out_dir.glob("*.webp")) / 1024
    print(f"[{vid}] marionete em loop: {len(verts)} vértices, {len(tris) // 3} triângulos, imagens {kb:.0f} KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", required=True)
    ap.add_argument("--site", action="store_true", help="copia para o site e liga no hall-life.json")
    args = ap.parse_args()
    v = next(x for x in C.load_manifest()["vignettes"] if x["id"] == args.only)
    st = C.load_state()["vignettes"][args.only]
    build(v, st)
    if args.site:
        RR.install(args.only)


if __name__ == "__main__":
    main()
