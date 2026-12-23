from uuid import uuid4


def demo(message, elements):
    """Small deterministic examples for local practice."""
    shapes = [e for e in elements if e["type"] in ("rectangle", "diamond", "ellipse")]
    selected = [e for e in shapes if e.get("selected")]
    targets = selected or shapes
    actions = []
    if "بوم" in message or "چی" in message:
        names = {"rectangle": "مستطیل", "ellipse": "بیضی", "diamond": "لوزی",
                 "arrow": "فلش", "text": "متن", "line": "خط"}
        lines = []
        for e in elements:
            desc = names.get(e["type"], e["type"]) + " " + e.get("label", "")
            if e.get("start") and e.get("end"):
                desc += f' ({e["start"]} → {e["end"]})'
            lines.append(f'{desc} · x={e.get("x")} y={e.get("y")}')
        reply = "\n".join(lines) or "بوم خالیه."
    elif "قرمز" in message:
        reply = "یک شکل رو انتخاب کن و دوباره بفرست."
        if len(targets) == 1:
            actions.append(dict(type="color", target=targets[0]["id"], color="#ffc9c9"))
            reply = "رنگ شکل رو تغییر می‌دم."
    elif "وصل" in message and "بکش" not in message:
        reply = "دقیقاً دو شکل رو انتخاب کن."
        if len(targets) == 2:
            a, b = sorted(targets, key=lambda e: e["x"])
            actions.append({"type": "connect", "id": uuid4().hex, "from": a["id"], "to": b["id"]})
            reply = "فلش رو از شکل سمت چپ به راست می‌کشم."
    elif "بکش" in message and ("مستطیل" in message or "دایره" in message):
        y = max([20] + [e["y"] + e["height"] for e in shapes]) + 80
        for word, shape, x in [("مستطیل", "rectangle", 100), ("دایره", "ellipse", 400)]:
            if word in message:
                actions.append(dict(type="create", shape=shape, id=uuid4().hex,
                                    x=x, y=y, width=120, height=120))
        if "وصل" in message and len(actions) == 2:
            actions.append({"type": "connect", "id": uuid4().hex,
                            "from": actions[0]["id"], "to": actions[1]["id"]})
        reply = "شکل‌ها رو روی بوم می‌ذارم."
    else:
        reply = "در حالت تمرینی از دکمه‌های نمونه استفاده کن. برای گفت‌وگوی آزاد کلید API لازم داری."
    return {"reply": reply, "actions": actions}
