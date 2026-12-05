/* v2.11.0 · Executive 3D: the scene's brand artwork and its projection helpers (the user's Codex v3.1.4 reference, build 3.1.4-nav-choice-preview.1, sha256 1f039f63…), unchanged. */
/* Attached artwork is embedded byte for byte. Clipping happens only when the scene draws it. */
var TX_MARKS = {"takween":{"crop":[26,28,1481,807],"width":1.94,"y":0.63,"clip":"M748 32 871 33 913 39 995 59 1124 112 1155 128 1214 165 1281 214 1351 273 1411 331 1464 388 1503 430 1483 460 1427 520 1330 611 1223 691 1123 750 1043 786 967 811 862 831 801 832 736 830 670 824 556 805 464 780 400 755 349 731 300 703 261 676 190 614 181 620 156 650 128 693 97 769 89 801 86 820 81 819 65 790 52 755 32 661 30 608 32 529 39 491 57 432 38 367 28 302 31 209 38 158 51 106 79 41 85 37 89 40 97 86 110 126 124 158 161 216 181 239 191 246 197 243 246 197 289 166 352 129 413 101 480 77 550 58 652 40 712 33Z","size":[1536,897],"src":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNjAgOTAiIHByZXNlcnZlQXNwZWN0UmF0aW89Im5vbmUiPjwhLS1wazpzcmMvYXBwLzk4X3cybWFya3MuanMjMS0tPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI0NGRUFGNCIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzE1NjA4MiIvPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjxyZWN0IHdpZHRoPSIxNjAiIGhlaWdodD0iOTAiIGZpbGw9InVybCgjZykiIG9wYWNpdHk9Ii4zNSIvPjwvc3ZnPg=="},"lumora":{"crop":[32,60,1431,766],"width":1.56,"y":0.65,"clip":"M230 66H1264L1457 442 1264 821H231L36 442Z","size":[1536,889],"src":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNjAgOTAiIHByZXNlcnZlQXNwZWN0UmF0aW89Im5vbmUiPjwhLS1wazpzcmMvYXBwLzk4X3cybWFya3MuanMjMi0tPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI0NGRUFGNCIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzE1NjA4MiIvPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjxyZWN0IHdpZHRoPSIxNjAiIGhlaWdodD0iOTAiIGZpbGw9InVybCgjZykiIG9wYWNpdHk9Ii4zNSIvPjwvc3ZnPg=="},"markb":{"crop":[49,36,244,262],"width":0.93,"y":0.68,"size":[338,338],"src":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNjAgOTAiIHByZXNlcnZlQXNwZWN0UmF0aW89Im5vbmUiPjwhLS1wazpzcmMvYXBwLzk4X3cybWFya3MuanMjMy0tPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI0NGRUFGNCIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzE1NjA4MiIvPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjxyZWN0IHdpZHRoPSIxNjAiIGhlaWdodD0iOTAiIGZpbGw9InVybCgjZykiIG9wYWNpdHk9Ii4zNSIvPjwvc3ZnPg=="}};
var txMarkLoad;

function txMarkKey(node) {
  if (node.kind === "kpi" && node.key === "fulfillment") return "takween";
  if (node.kind !== "product") return null;
  var title = String(node.title).trim().toLowerCase();
  return title === "lumora" ? "lumora" : title === "orvex" ? "markb" : null;
}

function txDecodeMark(mark) {
  return new Promise(function (resolve) {
    var img = new Image();
    img.onload = function () {
      try {
        var box = mark.crop, canvas = document.createElement("canvas");
        canvas.width = Math.min(768, box[2]);
        canvas.height = Math.round(box[3] * canvas.width / box[2]);
        var ctx = canvas.getContext("2d");
        ctx.scale(canvas.width / box[2], canvas.height / box[3]);
        ctx.translate(-box[0], -box[1]);
        if (mark.clip) ctx.clip(new Path2D(mark.clip));
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0);
        resolve(canvas);
      } catch (e) { resolve(null); }
    };
    img.onerror = function () { resolve(null); };
    img.src = mark.src;
  });
}

function txLoadMarks(nodes) {
  if (!txMarkLoad) txMarkLoad = Object.create(null);
  var keys = Array.from(new Set(nodes.map(txMarkKey).filter(Boolean)));
  return Promise.all(keys.map(function (key) {
    if (!txMarkLoad[key]) txMarkLoad[key] = txDecodeMark(TX_MARKS[key]).catch(function () { return null; });
    return txMarkLoad[key];
  })).then(function (images) {
    var out = Object.create(null);
    keys.forEach(function (key, i) { out[key] = images[i]; });
    return out;
  });
}

function txMarkIcon(node) {
  var key = txMarkKey(node), mark = TX_MARKS[key];
  if (!mark) return "";
  var id = "tx-mark-" + key;
  return '<svg class="tx-mark-icon" aria-hidden="true" focusable="false" viewBox="' + mark.crop.join(" ") + '">' +
    (mark.clip ? '<clipPath id="' + id + '"><path d="' + mark.clip + '"></path></clipPath>' : "") +
    '<image width="' + mark.size[0] + '" height="' + mark.size[1] + '" href="' + mark.src + '"' +
    (mark.clip ? ' clip-path="url(#' + id + ')"' : "") + '></image></svg>';
}

function txMarkRect(T, object, camera, width, height) {
  var at = object.getWorldPosition(new T.Vector3());
  var right = new T.Vector3(object.scale.x / 2, 0, 0).applyQuaternion(camera.quaternion);
  var up = new T.Vector3(0, object.scale.y / 2, 0).applyQuaternion(camera.quaternion);
  var tl = at.clone().sub(right).add(up).project(camera);
  var br = at.clone().add(right).sub(up).project(camera);
  return {l:(tl.x * .5 + .5) * width, r:(br.x * .5 + .5) * width,
    t:(.5 - tl.y * .5) * height, b:(.5 - br.y * .5) * height, z:tl.z};
}

