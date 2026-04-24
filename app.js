const SVG_NS = "http://www.w3.org/2000/svg";

const EXPORT_SVG_STYLE = `
  .tree-edge { fill: none; stroke: #89aca3; stroke-width: 2; }
  .tree-node { fill: #ffffff; stroke: #4d877a; stroke-width: 2; }
  .tree-label {
    fill: #223530;
    font-size: 14px;
    font-weight: 700;
    text-anchor: middle;
    dominant-baseline: central;
    font-family: "M PLUS Rounded 1c", "BIZ UDPGothic", "Yu Gothic UI", sans-serif;
  }
`;

const SECOND_LEVEL_COLORS = [
  "#c54444",
  "#2e74b5",
  "#2a9a65",
  "#b07322",
  "#8659aa",
  "#1c8f9d",
  "#bd4f77",
  "#6a7d35"
];

const state = {
  inputs: {
    root: ""
  },
  focused: null,
  isRestoringFocus: false
};

const editorContainer = document.getElementById("editorContainer");
const buildTreeButton = document.getElementById("buildTreeButton");
const downloadTreeButton = document.getElementById("downloadTreeButton");
const treeSvg = document.getElementById("treeSvg");
const emptyMessage = document.getElementById("emptyMessage");

init();

function init() {
  buildTreeButton.addEventListener("click", () => {
    const forest = buildForest();
    renderTree(forest);
  });
  downloadTreeButton.addEventListener("click", downloadLastDiagramAsPng);

  renderEditorPanels();
  renderTree([]);
}

function parseNodeNames(text) {
  return text
    .split(/[\r\n,、]+/)
    .map((value) => value.trim().replace(/^[\-*•・]\s*/, ""))
    .filter(Boolean);
}

function buildForest() {
  const buildChildren = (parentPath, depth) => {
    const names = parseNodeNames(state.inputs[parentPath] || "");

    return names.map((label, index) => {
      const path = parentPath === "root" ? `${index}` : `${parentPath}.${index}`;

      return {
        path,
        label,
        depth,
        children: buildChildren(path, depth + 1)
      };
    });
  };

  return buildChildren("root", 0);
}

function collectNodesByDepth(forest) {
  const grouped = new Map();
  const queue = [...forest];

  while (queue.length > 0) {
    const node = queue.shift();

    if (!grouped.has(node.depth)) {
      grouped.set(node.depth, []);
    }

    grouped.get(node.depth).push(node);

    for (const child of node.children) {
      queue.push(child);
    }
  }

  return grouped;
}

function renderEditorPanels() {
  const forest = buildForest();
  const grouped = collectNodesByDepth(forest);

  editorContainer.innerHTML = "";

  const level1Section = createInputSection(
    1,
    "最上位ノードを入力してください。複数入力できます。"
  );

  level1Section.append(
    createInputCard(
      "root",
      "第一階層ノード",
      "例: 食肉目 / 霊長目"
    )
  );

  editorContainer.append(level1Section);

  const depthList = Array.from(grouped.keys()).sort((a, b) => a - b);

  for (const depth of depthList) {
    const parents = grouped.get(depth);

    if (!parents || parents.length === 0) {
      continue;
    }

    const nextLevel = depth + 2;
    const section = createInputSection(
      nextLevel,
      `どの入力欄に書いたかで、親子関係が自動的に決まります。`
    );

    for (const parentNode of parents) {
      if (!(parentNode.path in state.inputs)) {
        state.inputs[parentNode.path] = "";
      }

      section.append(
        createInputCard(
          parentNode.path,
          `「${parentNode.label}」につながるノード`,
          `第${nextLevel}階層`
        )
      );
    }

    editorContainer.append(section);
  }

  restoreFocus();
}

function createInputSection(levelNumber, caption) {
  const section = document.createElement("section");
  section.className = "input-section";

  const title = document.createElement("h3");
  title.textContent = `第${levelNumber}階層の入力欄`;

  const sub = document.createElement("p");
  sub.textContent = caption;

  section.append(title, sub);
  return section;
}

function createInputCard(path, labelText, captionText) {
  const card = document.createElement("div");
  card.className = "input-card";

  const label = document.createElement("label");
  label.textContent = labelText;

  const caption = document.createElement("p");
  caption.className = "card-caption";
  caption.textContent = captionText;

  const textarea = document.createElement("textarea");
  textarea.dataset.path = path;
  textarea.value = state.inputs[path] || "";
  textarea.placeholder = "1行に1ノード、またはカンマ区切りで入力";

  textarea.addEventListener("input", (event) => {
    const target = event.currentTarget;
    const targetPath = target.dataset.path;
    const isComposing = event.isComposing || target.dataset.composing === "true";

    state.inputs[targetPath] = target.value;
    rememberFocus(target);

    if (!isComposing) {
      renderEditorPanels();
    }
  });

  textarea.addEventListener("compositionstart", (event) => {
    const target = event.currentTarget;
    target.dataset.composing = "true";
    rememberFocus(target);
  });

  textarea.addEventListener("compositionend", (event) => {
    const target = event.currentTarget;
    const targetPath = target.dataset.path;

    target.dataset.composing = "false";
    state.inputs[targetPath] = target.value;
    rememberFocus(target);
    renderEditorPanels();
  });

  textarea.addEventListener("focus", (event) => {
    rememberFocus(event.currentTarget);
  });

  textarea.addEventListener("keyup", (event) => {
    rememberFocus(event.currentTarget);
  });

  textarea.addEventListener("click", (event) => {
    rememberFocus(event.currentTarget);
  });

  card.append(label, caption, textarea);
  return card;
}

function rememberFocus(textarea) {
  if (state.isRestoringFocus) {
    return;
  }

  state.focused = {
    path: textarea.dataset.path,
    start: textarea.selectionStart,
    end: textarea.selectionEnd
  };
}

function restoreFocus() {
  if (!state.focused) {
    return;
  }

  const desiredPath = state.focused.path;
  const desiredStart = state.focused.start;
  const desiredEnd = state.focused.end;
  const textareas = editorContainer.querySelectorAll("textarea");
  const target = Array.from(textareas).find((textarea) => {
    return textarea.dataset.path === desiredPath;
  });

  if (!target) {
    return;
  }

  state.isRestoringFocus = true;

  if (document.activeElement !== target) {
    target.focus();
  }

  if (typeof desiredStart === "number" && typeof desiredEnd === "number") {
    const safeStart = Math.min(desiredStart, target.value.length);
    const safeEnd = Math.min(desiredEnd, target.value.length);
    target.setSelectionRange(safeStart, safeEnd);
    state.focused = {
      path: desiredPath,
      start: safeStart,
      end: safeEnd
    };
  }

  state.isRestoringFocus = false;
}

function renderTree(forest) {
  treeSvg.innerHTML = "";

  if (!forest.length) {
    treeSvg.style.display = "none";
    emptyMessage.style.display = "block";
    updateDownloadButtonState(false);
    return;
  }

  const layout = computeLayout(forest);

  treeSvg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
  treeSvg.setAttribute("width", String(layout.width));
  treeSvg.setAttribute("height", String(layout.height));
  treeSvg.style.display = "block";
  emptyMessage.style.display = "none";
  updateDownloadButtonState(true);

  const edgeLayer = document.createElementNS(SVG_NS, "g");
  const nodeLayer = document.createElementNS(SVG_NS, "g");
  const colorMap = buildSecondLevelColorMap(forest);

  drawEdges(forest, layout.positionMap, edgeLayer, colorMap);
  drawNodes(layout.positionMap, nodeLayer, colorMap);

  treeSvg.append(edgeLayer, nodeLayer);
}

function updateDownloadButtonState(canDownload) {
  downloadTreeButton.disabled = !canDownload;
}

function downloadLastDiagramAsPng() {
  if (!treeSvg.childElementCount) {
    return;
  }

  const width = Number(treeSvg.getAttribute("width")) || 1200;
  const height = Number(treeSvg.getAttribute("height")) || 800;
  const serializedSvg = serializeSvgForExport(width, height);
  const svgBlob = new Blob([serializedSvg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  const image = new Image();

  image.onload = () => {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;

    const context = canvas.getContext("2d");
    if (!context) {
      URL.revokeObjectURL(svgUrl);
      return;
    }

    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    URL.revokeObjectURL(svgUrl);
    canvas.toBlob((blob) => {
      if (!blob) {
        return;
      }

      const pngUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = pngUrl;
      anchor.download = createDownloadFileName();
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(pngUrl);
    }, "image/png");
  };

  image.onerror = () => {
    URL.revokeObjectURL(svgUrl);
  };

  image.src = svgUrl;
}

function serializeSvgForExport(width, height) {
  const clone = treeSvg.cloneNode(true);
  const style = document.createElementNS(SVG_NS, "style");

  style.textContent = EXPORT_SVG_STYLE;
  clone.prepend(style);
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  const serializer = new XMLSerializer();
  return serializer.serializeToString(clone);
}

function createDownloadFileName() {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  return `tree-diagram-${yyyy}${mm}${dd}-${hh}${mi}${ss}.png`;
}

function computeLayout(forest) {
  const grouped = collectNodesByDepth(forest);
  const depthList = Array.from(grouped.keys()).sort((a, b) => a - b);
  const leafSpans = computeLeafSpans(forest);

  const config = {
    columnGap: 250,
    leafGap: 74,
    leftPadding: 120,
    rightPadding: 150,
    topBottomPadding: 58,
    nodeHeight: 42
  };

  const maxDepth = depthList.length > 0 ? depthList[depthList.length - 1] : 0;
  const width = config.leftPadding + config.rightPadding + maxDepth * config.columnGap;
  const height =
    config.topBottomPadding * 2 +
    (leafSpans.totalLeaves > 1 ? (leafSpans.totalLeaves - 1) * config.leafGap : 0);

  const measureMap = measureNodeWidths(forest);
  const positionMap = new Map();

  for (const depth of depthList) {
    const nodes = grouped.get(depth);
    const cx = config.leftPadding + depth * config.columnGap;

    nodes.forEach((node) => {
      const nodeWidth = measureMap.get(node.path) || 120;
      const span = leafSpans.map.get(node.path) || { start: 0, end: 0 };
      const centerLeafIndex = (span.start + span.end) / 2;
      const cy = config.topBottomPadding + centerLeafIndex * config.leafGap;

      positionMap.set(node.path, {
        node,
        cx,
        cy,
        width: nodeWidth,
        height: config.nodeHeight
      });
    });
  }

  return { width, height, positionMap };
}

function measureNodeWidths(forest) {
  const map = new Map();

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const canMeasure = Boolean(context);

  if (canMeasure) {
    context.font = "14px 'M PLUS Rounded 1c', 'BIZ UDPGothic', 'Yu Gothic UI', sans-serif";
  }

  const walk = (nodes) => {
    for (const node of nodes) {
      const measured = canMeasure
        ? Math.ceil(context.measureText(node.label).width) + 36
        : 120;
      const width = Math.min(190, Math.max(96, measured));

      map.set(node.path, width);
      walk(node.children);
    }
  };

  walk(forest);
  return map;
}

function computeLeafSpans(forest) {
  const spanMap = new Map();
  let leafIndex = 0;

  const walk = (node) => {
    if (!node.children.length) {
      const span = { start: leafIndex, end: leafIndex };
      spanMap.set(node.path, span);
      leafIndex += 1;
      return span;
    }

    let start = Number.POSITIVE_INFINITY;
    let end = Number.NEGATIVE_INFINITY;

    for (const child of node.children) {
      const childSpan = walk(child);
      start = Math.min(start, childSpan.start);
      end = Math.max(end, childSpan.end);
    }

    const span = { start, end };
    spanMap.set(node.path, span);
    return span;
  };

  for (const rootNode of forest) {
    walk(rootNode);
  }

  return {
    map: spanMap,
    totalLeaves: Math.max(leafIndex, 1)
  };
}

function buildSecondLevelColorMap(forest) {
  const colorMap = new Map();
  let colorIndex = 0;

  for (const rootNode of forest) {
    for (const secondLevelNode of rootNode.children) {
      const color = SECOND_LEVEL_COLORS[colorIndex % SECOND_LEVEL_COLORS.length];
      colorMap.set(secondLevelNode.path, color);
      colorIndex += 1;
    }
  }

  return colorMap;
}

function getSecondLevelPath(path) {
  const segments = path.split(".");
  if (segments.length < 2) {
    return null;
  }
  return `${segments[0]}.${segments[1]}`;
}

function getNodeStrokeColor(node, colorMap) {
  if (node.depth < 2) {
    return null;
  }

  const secondLevelPath = getSecondLevelPath(node.path);
  return secondLevelPath ? colorMap.get(secondLevelPath) || null : null;
}

function getEdgeStrokeColor(childNode, colorMap) {
  if (childNode.depth < 2) {
    return null;
  }

  const secondLevelPath = getSecondLevelPath(childNode.path);
  return secondLevelPath ? colorMap.get(secondLevelPath) || null : null;
}

function drawEdges(nodes, positionMap, edgeLayer, colorMap) {
  for (const parent of nodes) {
    const parentPos = positionMap.get(parent.path);

    for (const child of parent.children) {
      const childPos = positionMap.get(child.path);

      if (!parentPos || !childPos) {
        continue;
      }

      const startX = parentPos.cx + parentPos.width / 2;
      const endX = childPos.cx - childPos.width / 2;
      const controlX = (startX + endX) / 2;

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute(
        "d",
        `M ${startX} ${parentPos.cy} C ${controlX} ${parentPos.cy}, ${controlX} ${childPos.cy}, ${endX} ${childPos.cy}`
      );
      path.setAttribute("class", "tree-edge");

      const strokeColor = getEdgeStrokeColor(child, colorMap);
      if (strokeColor) {
        path.style.stroke = strokeColor;
      }

      edgeLayer.append(path);
    }

    drawEdges(parent.children, positionMap, edgeLayer, colorMap);
  }
}

function drawNodes(positionMap, nodeLayer, colorMap) {
  for (const item of positionMap.values()) {
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", String(item.cx - item.width / 2));
    rect.setAttribute("y", String(item.cy - item.height / 2));
    rect.setAttribute("width", String(item.width));
    rect.setAttribute("height", String(item.height));
    rect.setAttribute("rx", "12");
    rect.setAttribute("ry", "12");
    rect.setAttribute("class", "tree-node");

    const strokeColor = getNodeStrokeColor(item.node, colorMap);
    if (strokeColor) {
      rect.style.stroke = strokeColor;
    }

    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("x", String(item.cx));
    text.setAttribute("y", String(item.cy));
    text.setAttribute("class", "tree-label");
    text.textContent = item.node.label;

    nodeLayer.append(rect, text);
  }
}
