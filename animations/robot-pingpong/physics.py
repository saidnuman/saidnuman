class BallPhysics:
    def __init__(self, config: dict):
        self.shots = config["shots"]
        self.table_y = config["table"]["top_y"] - config["ball"]["radius"]
        self.timeline = []
        t_acc = 0.0

        for shot in self.shots:
            dur = shot["duration"]
            dt1 = dur * shot["bounce_ratio"]
            dt2 = dur - dt1
            g = shot["gravity"]

            x0, y0 = shot["start_pos"]
            x1, y1 = shot["end_pos"]
            vx = (x1 - x0) / dur
            xb = x0 + vx * dt1

            # 1. Aşama: Raket -> Masa
            vy0 = (self.table_y - y0 - 0.5 * g * dt1 * dt1) / dt1
            # 2. Aşama: Masa -> Karşı Raket
            vy_bounce = (y1 - self.table_y - 0.5 * g * dt2 * dt2) / dt2

            self.timeline.append({
                "t_start": t_acc,
                "t_bounce": t_acc + dt1,
                "t_end": t_acc + dur,
                "dt1": dt1,
                "dt2": dt2,
                "g": g,
                "x0": x0,
                "y0": y0,
                "xb": xb,
                "x1": x1,
                "y1": y1,
                "vx": vx,
                "vy0": vy0,
                "vy_bounce": vy_bounce,
                "from": shot["from"],
                "intensity": shot["intensity"],
            })
            t_acc += dur

        self.total_duration = t_acc

    def sample(self, t: float) -> tuple[float, float]:
        t = t % self.total_duration
        for s in self.timeline:
            if s["t_start"] <= t <= s["t_end"]:
                local_t = t - s["t_start"]
                x = s["x0"] + s["vx"] * local_t
                if local_t <= s["dt1"]:
                    y = s["y0"] + s["vy0"] * local_t + 0.5 * s["g"] * (local_t ** 2)
                else:
                    tau = local_t - s["dt1"]
                    y = self.table_y + s["vy_bounce"] * tau + 0.5 * s["g"] * (tau ** 2)
                return x, y
        last = self.timeline[-1]
        return last["x1"], last["y1"]

    def get_bounce_events(self) -> list[dict]:
        return [
            {"t": s["t_bounce"], "x": s["xb"], "y": self.table_y, "intensity": s["intensity"]}
            for s in self.timeline
        ]

    def get_hit_events(self) -> list[dict]:
        return [
            {
                "t": s["t_start"],
                "side": s["from"],
                "x": s["x0"],
                "y": s["y0"],
                "intensity": s["intensity"],
            }
            for s in self.timeline
        ]
