import json
from pathlib import Path
from physics import BallPhysics
from kinematics import RobotArmKinematics, circular_dt


def fmt(val: float) -> str:
    return f"{val:.2f}".rstrip("0").rstrip(".")


def build_robot_svg(
    side: str,
    base_x: float,
    shoulder_y: float,
    floor_y: float,
    l1: float,
    l2: float,
    paddle_offset: float,
    t1_vals: str,
    t2_vals: str,
    w_vals: str,
    key_times: str,
    dur: str,
    stroke: str,
    bg: str,
) -> str:
    mirror = " scale(-1, 1)" if side == "right" else ""
    base_top = floor_y - 14
    pedestal_top = floor_y - 20

    return f"""
  <!-- {side.upper()} ROBOT -->
  <g id="robot-{side}" transform="translate({fmt(base_x)}, {fmt(shoulder_y)}){mirror}">
    <!-- Taban Gövdesi -->
    <g stroke="{stroke}" stroke-width="1.8" fill="{bg}" stroke-linejoin="round">
      <rect x="-22" y="{fmt(base_top - shoulder_y)}" width="44" height="14" rx="2"/>
      <rect x="-15" y="{fmt(pedestal_top - shoulder_y)}" width="30" height="6" rx="1"/>
      <circle cx="-12" cy="{fmt(base_top - shoulder_y + 7)}" r="1.4" fill="{stroke}" stroke="none"/>
      <line x1="6" y1="{fmt(base_top - shoulder_y + 5)}" x2="15" y2="{fmt(base_top - shoulder_y + 5)}" stroke-width="1.3"/>
      <line x1="6" y1="{fmt(base_top - shoulder_y + 9)}" x2="12" y2="{fmt(base_top - shoulder_y + 9)}" stroke-width="1.3"/>
    </g>

    <!-- Üst Kol (Omuz Eklemi) -->
    <g id="upper-{side}">
      <animateTransform attributeName="transform" type="rotate"
        values="{t1_vals}" keyTimes="{key_times}" dur="{dur}s" repeatCount="indefinite"/>
      <!-- Üst Kol Gövdesi -->
      <path d="M 0,-7 L {fmt(l1)},-5.5 L {fmt(l1)},5.5 L 0,7 Z" fill="{bg}" stroke="{stroke}" stroke-width="1.8" stroke-linejoin="round"/>
      <line x1="12" y1="0" x2="{fmt(l1 - 12)}" y2="0" stroke="{stroke}" stroke-width="1.1" stroke-dasharray="6 4"/>
      <!-- Omuz Mafsalı -->
      <circle cx="0" cy="0" r="9.5" fill="{bg}" stroke="{stroke}" stroke-width="1.8"/>
      <circle cx="0" cy="0" r="4.2" fill="none" stroke="{stroke}" stroke-width="1.4"/>
      <circle cx="0" cy="0" r="1.4" fill="{stroke}"/>

      <!-- Ön Kol (Dirsek Eklemi) -->
      <g transform="translate({fmt(l1)}, 0)">
        <g id="forearm-{side}">
          <animateTransform attributeName="transform" type="rotate"
            values="{t2_vals}" keyTimes="{key_times}" dur="{dur}s" repeatCount="indefinite"/>
          <!-- Ön Kol Gövdesi -->
          <path d="M 0,-5.5 L {fmt(l2)},-3.8 L {fmt(l2)},3.8 L 0,5.5 Z" fill="{bg}" stroke="{stroke}" stroke-width="1.8" stroke-linejoin="round"/>
          <line x1="10" y1="0" x2="{fmt(l2 - 10)}" y2="0" stroke="{stroke}" stroke-width="1.1"/>
          <!-- Dirsek Mafsalı -->
          <circle cx="0" cy="0" r="7.5" fill="{bg}" stroke="{stroke}" stroke-width="1.8"/>
          <circle cx="0" cy="0" r="3" fill="none" stroke="{stroke}" stroke-width="1.3"/>

          <!-- Bilek ve Raket -->
          <g transform="translate({fmt(l2)}, 0)">
            <g id="wrist-{side}">
              <animateTransform attributeName="transform" type="rotate"
                values="{w_vals}" keyTimes="{key_times}" dur="{dur}s" repeatCount="indefinite"/>
              <!-- Tutucu / Sap -->
              <rect x="-2" y="-3.2" width="11" height="6.4" rx="1.5" fill="{bg}" stroke="{stroke}" stroke-width="1.6"/>
              <line x1="9" y1="0" x2="{fmt(paddle_offset - 5)}" y2="0" stroke="{stroke}" stroke-width="2.4" stroke-linecap="round"/>
              <!-- Raket Kafası -->
              <ellipse cx="{fmt(paddle_offset)}" cy="0" rx="5.5" ry="11.5" fill="{bg}" stroke="{stroke}" stroke-width="2"/>
              <line x1="{fmt(paddle_offset + 1.5)}" y1="-7" x2="{fmt(paddle_offset + 1.5)}" y2="7" stroke="{stroke}" stroke-width="1" opacity="0.7"/>
              <!-- Bilek Mafsalı -->
              <circle cx="0" cy="0" r="4.8" fill="{bg}" stroke="{stroke}" stroke-width="1.6"/>
              <circle cx="0" cy="0" r="1.5" fill="{stroke}"/>
            </g>
          </g>
        </g>
      </g>
    </g>
  </g>"""


def build_hud_svg(w: float, h: float, stroke: str) -> str:
    return f"""
  <!-- KÖŞE HUD ÇERÇEVESİ -->
  <g stroke="{stroke}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.88">
    <!-- Sol Üst -->
    <polyline points="12,{fmt(h - 16)} 12,34 32,14 90,14"/>
    <line x1="98" y1="18" x2="104" y2="10"/>
    <line x1="104" y1="18" x2="110" y2="10"/>
    <line x1="110" y1="18" x2="116" y2="10"/>
    <line x1="116" y1="18" x2="122" y2="10"/>
    <!-- Sağ Alt -->
    <polyline points="{fmt(w - 12)},36 {fmt(w - 12)},{fmt(h - 28)} {fmt(w - 32)},{fmt(h - 10)} {fmt(w - 92)},{fmt(h - 10)}"/>
    <line x1="{fmt(w - 100)}" y1="{fmt(h - 6)}" x2="{fmt(w - 106)}" y2="{fmt(h - 14)}"/>
    <line x1="{fmt(w - 106)}" y1="{fmt(h - 6)}" x2="{fmt(w - 112)}" y2="{fmt(h - 14)}"/>
    <line x1="{fmt(w - 112)}" y1="{fmt(h - 6)}" x2="{fmt(w - 118)}" y2="{fmt(h - 14)}"/>
    <line x1="{fmt(w - 118)}" y1="{fmt(h - 6)}" x2="{fmt(w - 124)}" y2="{fmt(h - 14)}"/>
  </g>"""


def generate():
    base_dir = Path(__file__).parent
    config = json.loads((base_dir / "config.json").read_text(encoding="utf-8"))

    w = config["canvas"]["width"]
    h = config["canvas"]["height"]
    bg = config["canvas"]["background"]
    stroke = config["canvas"]["stroke_color"]
    accent = config["canvas"]["accent_color"]
    rx = config["canvas"]["corner_radius"]

    fps = config["animation"]["fps"]
    trail_pts = config["animation"]["trail_points"]
    trail_dt = config["animation"]["trail_dt"]

    physics = BallPhysics(config)
    total_dur = physics.total_duration
    hit_events = physics.get_hit_events()
    bounce_events = physics.get_bounce_events()
    kinematics = RobotArmKinematics(config, hit_events, total_dur)

    num_frames = int(round(total_dur * fps))
    times = [i * (total_dur / num_frames) for i in range(num_frames)] + [total_dur]
    key_times = ";".join(fmt(t / total_dur) for t in times)

    # Örneklem listeleri
    ball_cx, ball_cy, trail_vals = [], [], []
    l_t1, l_t2, l_w = [], [], []
    r_t1, r_t2, r_w = [], [], []

    hit_opacities = [[] for _ in hit_events]
    bounce_opacities = [[] for _ in bounce_events]

    for t in times:
        bx, by = physics.sample(t)
        ball_cx.append(fmt(bx))
        ball_cy.append(fmt(by))

        # Dinamik parabolik iz
        pts = []
        for k in range(trail_pts):
            tx, ty = physics.sample(t - k * trail_dt)
            pts.append(f"{fmt(tx)},{fmt(ty)}")
        trail_vals.append(" ".join(pts))

        # Robot kolları
        a1, a2, aw = kinematics.sample_arm(t, "left")
        l_t1.append(fmt(a1))
        l_t2.append(fmt(a2))
        l_w.append(fmt(aw))

        b1, b2, bw = kinematics.sample_arm(t, "right")
        r_t1.append(fmt(b1))
        r_t2.append(fmt(b2))
        r_w.append(fmt(bw))

        # Raket temas kıvılcım opaklıkları
        for idx, ev in enumerate(hit_events):
            dt = circular_dt(t, ev["t"], total_dur)
            op = max(0.0, 1.0 - dt / 0.16) if 0.0 <= dt <= 0.16 else 0.0
            hit_opacities[idx].append(fmt(op))

        # Masa sekme dalgası opaklıkları
        for idx, ev in enumerate(bounce_events):
            dt = circular_dt(t, ev["t"], total_dur)
            op = max(0.0, 1.0 - dt / 0.18) if 0.0 <= dt <= 0.18 else 0.0
            bounce_opacities[idx].append(fmt(op))

    dur_str = fmt(total_dur)

    # Masa koordinatları
    tb = config["table"]
    tx_left = tb["center_x"] - tb["width"] / 2.0
    tx_right = tb["center_x"] + tb["width"] / 2.0
    ty = tb["top_y"]
    fy = tb["floor_y"]
    net_top = ty - tb["net_height"]

    # Temas efektleri SVG blokları
    effects_svg = []
    for idx, ev in enumerate(hit_events):
        direction = 1 if ev["side"] == "left" else -1
        scale = ev["intensity"]
        ex, ey = ev["x"] + direction * 6, ev["y"]
        ops = ";".join(hit_opacities[idx])
        effects_svg.append(f"""
    <g transform="translate({fmt(ex)}, {fmt(ey)}) scale({direction}, 1)" stroke="{accent}" stroke-width="1.6" stroke-linecap="round">
      <line x1="4" y1="-9" x2="{fmt(10 * scale)}" y2="{fmt(-15 * scale)}"/>
      <line x1="6" y1="0" x2="{fmt(14 * scale)}" y2="0"/>
      <line x1="4" y1="9" x2="{fmt(10 * scale)}" y2="{fmt(15 * scale)}"/>
      <animate attributeName="opacity" values="{ops}" keyTimes="{key_times}" dur="{dur_str}s" repeatCount="indefinite"/>
    </g>""")

    for idx, ev in enumerate(bounce_events):
        ex = ev["x"]
        ops = ";".join(bounce_opacities[idx])
        effects_svg.append(f"""
    <g transform="translate({fmt(ex)}, {fmt(ty)})" stroke="{accent}" stroke-width="1.5" fill="none" stroke-linecap="round">
      <ellipse cx="0" cy="0" rx="12" ry="2.2"/>
      <line x1="-6" y1="-3" x2="-11" y2="-8"/>
      <line x1="6" y1="-3" x2="11" y2="-8"/>
      <animate attributeName="opacity" values="{ops}" keyTimes="{key_times}" dur="{dur_str}s" repeatCount="indefinite"/>
    </g>""")

    bg_rect = (
        ""
        if bg.lower() == "transparent"
        else f'  <rect width="{w}" height="{h}" rx="{rx}" fill="{bg}"/>'
    )
    solid_fill = "#000000" if bg.lower() == "transparent" else bg

    hud_svg = build_hud_svg(w, h, stroke) if config["canvas"]["show_hud"] else ""

    left_robot = build_robot_svg(
        "left",
        config["robot"]["left_base_x"],
        config["robot"]["shoulder_y"],
        fy,
        config["robot"]["upper_arm_len"],
        config["robot"]["forearm_len"],
        config["robot"]["paddle_offset"],
        ";".join(l_t1),
        ";".join(l_t2),
        ";".join(l_w),
        key_times,
        dur_str,
        stroke,
        solid_fill,
    )
    right_robot = build_robot_svg(
        "right",
        config["robot"]["right_base_x"],
        config["robot"]["shoulder_y"],
        fy,
        config["robot"]["upper_arm_len"],
        config["robot"]["forearm_len"],
        config["robot"]["paddle_offset"],
        ";".join(r_t1),
        ";".join(r_t2),
        ";".join(r_w),
        key_times,
        dur_str,
        stroke,
        solid_fill,
    )

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
{bg_rect}
{hud_svg}

  <!-- ZEMİN ÇİZGİSİ -->
  <line x1="12" y1="{fmt(fy)}" x2="{fmt(w - 12)}" y2="{fmt(fy)}" stroke="{stroke}" stroke-width="1.6"/>

  <!-- MASA TENİSİ MASASI VE FİLE -->
  <g id="table" stroke="{stroke}" stroke-width="1.8" fill="{solid_fill}" stroke-linejoin="round">
    <!-- Masa Üst Yüzeyi (Hafif Perspektif) -->
    <polygon points="{fmt(tx_left + 12)},{fmt(ty - 4)} {fmt(tx_right - 12)},{fmt(ty - 4)} {fmt(tx_right)},{fmt(ty + 4)} {fmt(tx_left)},{fmt(ty + 4)}"/>
    <line x1="{fmt(tx_left + 4)}" y1="{fmt(ty + 1)}" x2="{fmt(tx_right - 4)}" y2="{fmt(ty + 1)}" stroke-width="1.1" opacity="0.6"/>
    <!-- Ayaklar -->
    <polygon points="{fmt(tx_left + 26)},{fmt(ty + 4)} {fmt(tx_left + 38)},{fmt(ty + 4)} {fmt(tx_left + 34)},{fmt(fy)} {fmt(tx_left + 28)},{fmt(fy)}"/>
    <polygon points="{fmt(tx_right - 38)},{fmt(ty + 4)} {fmt(tx_right - 26)},{fmt(ty + 4)} {fmt(tx_right - 28)},{fmt(fy)} {fmt(tx_right - 34)},{fmt(fy)}"/>
    <!-- File -->
    <rect x="{fmt(tb['center_x'] - 2)}" y="{fmt(net_top)}" width="4" height="{fmt(tb['net_height'] + 6)}" fill="{solid_fill}" stroke="{stroke}" stroke-width="1.6"/>
    <line x1="{fmt(tb['center_x'])}" y1="{fmt(net_top)}" x2="{fmt(tb['center_x'])}" y2="{fmt(ty + 4)}" stroke-width="1" stroke-dasharray="2 2"/>
  </g>
{left_robot}
{right_robot}

  <!-- TOP İZİ VE TOP -->
  <polyline fill="none" stroke="{accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.72">
    <animate attributeName="points" values="{';'.join(trail_vals)}" keyTimes="{key_times}" dur="{dur_str}s" repeatCount="indefinite"/>
  </polyline>
  <circle r="{fmt(config['ball']['radius'])}" fill="{accent}">
    <animate attributeName="cx" values="{';'.join(ball_cx)}" keyTimes="{key_times}" dur="{dur_str}s" repeatCount="indefinite"/>
    <animate attributeName="cy" values="{';'.join(ball_cy)}" keyTimes="{key_times}" dur="{dur_str}s" repeatCount="indefinite"/>
  </circle>

  <!-- TEMAS VE SEKME EFEKTLERİ -->
  <g id="effects">
{''.join(effects_svg)}
  </g>
</svg>
"""

    out_path = base_dir.parent.parent / "assets" / "robot-pingpong.svg"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(svg, encoding="utf-8")
    print(f"Oluşturuldu: {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    generate()
