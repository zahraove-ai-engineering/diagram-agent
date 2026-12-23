from uuid import uuid4


def demo(message, elements):
    """Small deterministic examples for local practice."""

    message = message.strip().lower()

    shapes = [
        e for e in elements
        if e["type"] in ("rectangle", "diamond", "ellipse")
    ]

    selected = [e for e in shapes if e.get("selected")]
    targets = selected or shapes
    actions = []

    if "canvas" in message or "what" in message:
        names = {
            "rectangle": "rectangle",
            "ellipse": "ellipse",
            "diamond": "diamond",
            "arrow": "arrow",
            "text": "text",
            "line": "line"
        }

        lines = []

        for e in elements:
            desc = names.get(e["type"], e["type"]) + " " + e.get("label", "")

            if e.get("start") and e.get("end"):
                desc += f' ({e["start"]} → {e["end"]})'

            lines.append(f'{desc} · x={e.get("x")} y={e.get("y")}')

        reply = "\n".join(lines) or "The canvas is empty."

    elif "red" in message:
        reply = "Please select a shape and try again."

        if len(targets) == 1:
            actions.append(
                dict(
                    type="color",
                    target=targets[0]["id"],
                    color="#ffc9c9"
                )
            )

            reply = "I'll change the shape's color to red."

    elif "connect" in message and "draw" not in message:
        reply = "Please select exactly two shapes."

        if len(targets) == 2:
            a, b = sorted(targets, key=lambda e: e["x"])

            actions.append({
                "type": "connect",
                "id": uuid4().hex,
                "from": a["id"],
                "to": b["id"]
            })

            reply = "I'll draw an arrow from the left shape to the right shape."

    elif "draw" in message and ("rectangle" in message or "circle" in message):
        y = max([20] + [e["y"] + e["height"] for e in shapes]) + 80

        for word, shape, x in [
            ("rectangle", "rectangle", 100),
            ("circle", "ellipse", 400)
        ]:
            if word in message:
                actions.append(
                    dict(
                        type="create",
                        shape=shape,
                        id=uuid4().hex,
                        x=x,
                        y=y,
                        width=120,
                        height=120
                    )
                )

        if "connect" in message and len(actions) == 2:
            actions.append({
                "type": "connect",
                "id": uuid4().hex,
                "from": actions[0]["id"],
                "to": actions[1]["id"]
            })

        reply = "I'll draw the shapes on the canvas."

    else:
        reply = (
            "Please use the example buttons in demo mode. "
            "An API key is required for free-form conversations."
        )

    return {"reply": reply, "actions": actions}