import {convertToExcalidrawElements} from "@excalidraw/excalidraw";

function getElementLabel(element, allElements) {
  if (element.type === "text") return element.text || "";

  const textBinding = (element.boundElements || []).find(
    (item) => item.type === "text"
  );
  if (!textBinding) return "";

  const textElement = allElements.find((item) => item.id === textBinding.id);
  return textElement?.text || "";
}

export function makeDiagramContext(api) {
  const elements = api.getSceneElements();
  const selected = api.getAppState().selectedElementIds;
  return elements
    .filter((element) => !element.isDeleted && !(element.type === "text" && element.containerId))
    .filter((element) =>
      ["rectangle", "ellipse", "diamond", "text", "arrow", "line"].includes(element.type)
    )
    .map((element) => ({
      id: element.id,
      type: element.type, selected: !!selected[element.id], color: element.backgroundColor,
      label: getElementLabel(element, elements),
      x: Math.round(element.x || 0),
      y: Math.round(element.y || 0),
      width: Math.round(element.width || 0),
      height: Math.round(element.height || 0),
      start: element.startBinding?.elementId || null,
      end: element.endBinding?.elementId || null,
    }));
}

function changed(element, updates) {
  return {
    ...element,
    ...updates,
    version: (element.version || 0) + 1,
    versionNonce: Math.floor(Math.random() * 2_000_000_000),
  };
}

export function applyAgentActions(api, actions) {
  if (!api || !Array.isArray(actions) || actions.length === 0) return;

  // Keep deleted elements too; Excalidraw uses them for its undo history.
  let scene = api.getSceneElementsIncludingDeleted
    ? [...api.getSceneElementsIncludingDeleted()]
    : [...api.getSceneElements()];

  for (const action of actions) {
    if (["create","connect"].includes(action.type) && action.id && scene.some(e=>e.id===String(action.id)))
      throw Error("Duplicate ID. Please try again.");
    if (action.target && !scene.some(e=>e.id===action.target && !e.isDeleted))
      throw Error("The requested element was not found.");
    if (action.type === "color") {
      scene = scene.map(e=>e.id===action.target ? changed(e,{backgroundColor:action.color}) : e);
    }
    if (action.type === "create") {
      const shape = action.shape || "rectangle";
      const x = Number(action.x ?? 100);
      const y = Number(action.y ?? 100);
      const width = Number(action.width ?? 180);
      const height = Number(action.height ?? 100);
      const id = String(action.id || `agent_${Date.now()}_${scene.length}`);

      let skeleton;
      if (shape === "text") {
        skeleton = {
          type: "text",
          id,
          x,
          y,
          text: String(action.label || "Text"),
        };
      } else {
        const supportedShape = ["rectangle", "ellipse", "diamond"].includes(shape)
          ? shape
          : "rectangle";

        skeleton = {
          type: supportedShape,
          id,
          x,
          y,
          width,
          height,
          backgroundColor: "#e7f5ff",
          strokeColor: "#1971c2",
          ...(action.label
            ? { label: { text: String(action.label) } }
            : {}),
        };
      }

      const created = convertToExcalidrawElements([skeleton], {
        regenerateIds: false,
      });
      scene.push(...created);
    }

    if (action.type === "connect") {
      const from = String(action.from || "");
      const to = String(action.to || "");
      const startElement = scene.find(
        (element) => element.id === from && !element.isDeleted
      );
      const endElement = scene.find(
        (element) => element.id === to && !element.isDeleted
      );

      if (![startElement,endElement].every(e=>["rectangle","ellipse","diamond"].includes(e?.type)) || from===to)
        throw Error("Two distinct shapes are required to create a connection.");

      const startX = (startElement.x || 0) + (startElement.width || 0) / 2;
      const startY = (startElement.y || 0) + (startElement.height || 0) / 2;
      const endX = (endElement.x || 0) + (endElement.width || 0) / 2;
      const endY = (endElement.y || 0) + (endElement.height || 0) / 2;

      const arrowSkeleton = {
        type: "arrow",
        id: String(action.id || `arrow_${Date.now()}_${scene.length}`),
        x: startX,
        y: startY,
        points: [
          [0, 0],
          [endX - startX, endY - startY],
        ],
        start: { id: from },
        end: { id: to },
        endArrowhead: "arrow",
        ...(action.label ? { label: { text: String(action.label) } } : {}),
      };

      // Resolve both endpoints in the same conversion. Keep the original shapes.
      const endpoints = [startElement,endElement].map(({id,type,x,y,width,height,angle})=>
        ({id,type,x,y,width,height,angle}));
      const converted = convertToExcalidrawElements([...endpoints,arrowSkeleton],{regenerateIds:false});
      const arrow = converted.find(e=>e.id===arrowSkeleton.id);
      if (arrow?.startBinding?.elementId!==from || arrow?.endBinding?.elementId!==to)
        throw Error("Failed to connect the arrow.");
      scene = scene.map(e=>[from,to].includes(e.id) ? changed(e,{
        boundElements:[...(e.boundElements || []),{type:"arrow",id:arrow.id}]
      }) : e);
      scene.push(...converted.filter(e=>e.id!==from && e.id!==to));
    }

    if (action.type === "move") {
      const target = String(action.target || "");
      const original=scene.find(e=>e.id===target);
      if (original?.boundElements?.some(b=>b.type==="arrow"))
        throw Error("Drag the connected shape with your mouse to move it.");
      scene = scene.map(e=>e.containerId===target ? changed(e,{
        x:e.x + Number(action.x ?? original.x)-original.x,
        y:e.y + Number(action.y ?? original.y)-original.y
      }) : e);
      scene = scene.map((element) =>
        element.id === target && !element.isDeleted
          ? changed(element, {
              x: Number(action.x ?? element.x),
              y: Number(action.y ?? element.y),
            })
          : element
      );
    }

    if (action.type === "delete") {
      const target = String(action.target || "");
      const targetElement = scene.find((element) => element.id === target);
      const idsToDelete = new Set([target]);

      if (targetElement?.boundElements?.some(b=>b.type==="arrow"))
        throw Error("Remove the connected arrow first.");
      scene = scene.map(e=>e.boundElements?.some(b=>b.id===target)
        ? changed(e,{boundElements:e.boundElements.filter(b=>b.id!==target)}) : e);
      (targetElement?.boundElements || []).forEach((bound) => {
        if (bound.type === "text") idsToDelete.add(bound.id);
      });

      scene = scene.map((element) =>
        idsToDelete.has(element.id) && !element.isDeleted
          ? changed(element, { isDeleted: true })
          : element
      );
    }

    if (action.type === "update_label") {
      const target = String(action.target || "");
      const targetElement = scene.find((element) => element.id === target);
      let textIds = new Set();

      if (targetElement?.type === "text") {
        textIds.add(target);
      } else {
        (targetElement?.boundElements || []).forEach((bound) => {
          if (bound.type === "text") textIds.add(bound.id);
        });
      }

      if (!textIds.size) throw Error("This shape has no label to update.");
      scene = scene.map((element) =>
        textIds.has(element.id) && !element.isDeleted
          ? changed(element, { text: String(action.label || ""), originalText: String(action.label || "") })
          : element
      );
    }

  }
  api.updateScene({ elements: scene });
}
