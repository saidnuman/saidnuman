import math


def ease_in_out(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3.0 - 2.0 * u)


def ease_out_cubic(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return 1.0 - (1.0 - u) ** 3


def ease_in_cubic(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u ** 3


def lerp(a: float, b: float, u: float) -> float:
    return a + (b - a) * u


def circular_dt(t: float, event_t: float, total: float) -> float:
    """t ile event_t arasındaki en kısa işaretli zaman farkı [-total/2, +total/2]."""
    diff = (t - event_t) % total
    if diff > total / 2.0:
        diff -= total
    return diff


class RobotArmKinematics:
    def __init__(self, config: dict, hit_events: list[dict], total_duration: float):
        r = config["robot"]
        self.l1 = r["upper_arm_len"]
        self.l2 = r["forearm_len"]
        self.paddle_offset = r["paddle_offset"]
        self.shoulder_y = r["shoulder_y"]
        self.base_x = {
            "left": r["left_base_x"],
            "right": r["right_base_x"],
        }
        self.total_duration = total_duration
        self.hits = {
            "left": [h for h in hit_events if h["side"] == "left"],
            "right": [h for h in hit_events if h["side"] == "right"],
        }

    def solve_ik_local(self, target_x: float, target_y: float) -> tuple[float, float]:
        """Yerel koordinatlarda (omuz = 0,0; +x ileri, +y aşağı) dirsek-yukarı 2D IK."""
        dist = math.hypot(target_x, target_y)
        min_d = abs(self.l1 - self.l2) + 1.0
        max_d = self.l1 + self.l2 - 1.0
        dist = max(min_d, min(max_d, dist))

        alpha = math.atan2(target_y, target_x)
        cos_a = (self.l1 ** 2 + dist ** 2 - self.l2 ** 2) / (2.0 * self.l1 * dist)
        cos_a = max(-1.0, min(1.0, cos_a))
        a = math.acos(cos_a)

        cos_b = (self.l1 ** 2 + self.l2 ** 2 - dist ** 2) / (2.0 * self.l1 * self.l2)
        cos_b = max(-1.0, min(1.0, cos_b))
        b = math.acos(cos_b)

        theta1 = alpha - a          # Üst kol açısı (radyan)
        theta2_rel = math.pi - b    # Ön kolun üst kola göre bağıl açısı (radyan)
        return math.degrees(theta1), math.degrees(theta2_rel)

    def sample_arm(self, t: float, side: str) -> tuple[float, float, float]:
        """Verilen an için (theta1_deg, theta2_rel_deg, wrist_rel_deg) döner."""
        sx = self.base_x[side]
        sy = self.shoulder_y
        sign = 1.0 if side == "left" else -1.0

        # Bekleme (Idle) pozisyonu (yerel koordinatta)
        phase = 2.0 * math.pi * (t / self.total_duration)
        idle_x = 46.0 + 3.0 * math.sin(phase * 2.0 + (0.0 if side == "left" else math.pi))
        idle_y = -34.0 + 2.5 * math.cos(phase * 2.0)
        idle_paddle_world = -8.0

        # En yakın vuruş olayını bul
        side_hits = self.hits[side]
        nearest = min(side_hits, key=lambda h: abs(circular_dt(t, h["t"], self.total_duration)))
        dt = circular_dt(t, nearest["t"], self.total_duration)

        # Temas anında bileğin hedefi (raket merkezinden paddle_offset kadar geride)
        hit_local_x = (nearest["x"] - sx) * sign - self.paddle_offset
        hit_local_y = nearest["y"] - sy
        power = nearest["intensity"]

        # Geri çekilme (Windup) ve vuruş sonrası takip (Follow-through) noktaları
        windup_x = hit_local_x - 20.0 * power
        windup_y = hit_local_y + 7.0
        windup_paddle = -32.0 * power

        hit_paddle = 8.0 * power

        follow_x = hit_local_x + 12.0 * power
        follow_y = hit_local_y - 10.0 * power
        follow_paddle = 28.0 * power

        # 4 Fazlı zamanlama penceresi
        if -0.44 <= dt < -0.14:
            # Faz 1: Hazırlık (Idle -> Windup)
            u = ease_in_out((dt + 0.44) / 0.30)
            wx = lerp(idle_x, windup_x, u)
            wy = lerp(idle_y, windup_y, u)
            paddle_world = lerp(idle_paddle_world, windup_paddle, u)
        elif -0.14 <= dt < 0.0:
            # Faz 2: Hızlı Vuruş (Windup -> Contact)
            u = ease_in_cubic((dt + 0.14) / 0.14)
            wx = lerp(windup_x, hit_local_x, u)
            wy = lerp(windup_y, hit_local_y, u)
            paddle_world = lerp(windup_paddle, hit_paddle, u)
        elif 0.0 <= dt < 0.16:
            # Faz 3: Takip (Contact -> Follow-through)
            u = ease_out_cubic(dt / 0.16)
            wx = lerp(hit_local_x, follow_x, u)
            wy = lerp(hit_local_y, follow_y, u)
            paddle_world = lerp(hit_paddle, follow_paddle, u)
        elif 0.16 <= dt < 0.46:
            # Faz 4: Toparlanma (Follow-through -> Idle)
            u = ease_in_out((dt - 0.16) / 0.30)
            wx = lerp(follow_x, idle_x, u)
            wy = lerp(follow_y, idle_y, u)
            paddle_world = lerp(follow_paddle, idle_paddle_world, u)
        else:
            wx, wy, paddle_world = idle_x, idle_y, idle_paddle_world

        theta1, theta2_rel = self.solve_ik_local(wx, wy)
        # Bilek açısı: raketin dünya açısını koruyacak şekilde bağıl açı
        wrist_rel = paddle_world - (theta1 + theta2_rel)
        return theta1, theta2_rel, wrist_rel
