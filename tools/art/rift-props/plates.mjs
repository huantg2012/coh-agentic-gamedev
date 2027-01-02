/** Ink elevations on independent drafting planes. All paths use survey units.
 * No meshes or camera projections are read here. */
import sharp from "sharp";
import { join } from "node:path";
import { catalog } from "./catalog.mjs";
const dest = process.argv[2];
let svg;
const put = (s) => (svg += s);
const ink = "#272f32",
  paper = "#f0eadc",
  bone = "#d6c9ab",
  bronze = "#aa7d46",
  tar = "#454542",
  red = "#984629",
  green = "#44776f",
  grey = "#84827a",
  dark = "#373839",
  salt = "#e9dec8";
const shades = ["#5d6265", "#807d72", "#969484", "#7e8986"];
function path(d, fill = "none", color = ink, w = 0.11) {
  put(`<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${w}"/>`);
}
function dot(x, y, r, c = bone, ry = r, w = 0.11) {
  put(
    `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${c}" stroke="${ink}" stroke-width="${w}"/>`,
  );
}
function rect(x, y, w, h, c = tar, sw = 0.11) {
  put(
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${ink}" stroke-width="${sw}"/>`,
  );
}
function line(x, y, a, b, c = ink, w = 0.09) {
  path("M" + x + " " + y + " L" + a + " " + b, "none", c, w);
}
function label(x, y, s, size, fill = ink, anchor = "start") {
  put(
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-family="PingFang SC, sans-serif">${s}</text>`,
  );
}
function group(t, fn) {
  put('<g transform="' + t + '">');
  fn();
  put("</g>");
}
function around(n, fn, offset = 0) {
  for (let i = 0; i < n; i++)
    group("rotate(" + (offset + (i * 360) / n) + ")", () => fn(i));
}
function wire(d, w, c = bone) {
  path(d, "none", ink, w + 0.22);
  path(d, "none", c, w);
  path(d, "none", salt, w * 0.17);
}
function begin(title, subtitle, n) {
  svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2640" height="1728" viewBox="0 0 2200 1440" stroke-linejoin="round" stroke-linecap="round">';
  put(
    '<defs><pattern id="h" patternUnits="userSpaceOnUse" width="26" height="26"><path d="M0 26V0H26" fill="none" stroke="#cdc6b7" stroke-width=".7"/></pattern></defs>',
  );
  rect(0, 0, 2200, 1440, paper);
  rect(36, 36, 2128, 1368, "url(#h)", 1.7);
  rect(36, 36, 2128, 124, "#e5dfd0", 1.7);
  rect(36, 36, 130, 124, ink);
  label(102, 117, n, 48, paper, "middle");
  label(212, 117, title, 49);
  label(2102, 114, subtitle, 29, green, "end");
}
async function finish(world, key, kind) {
  put("</svg>");
  await sharp(Buffer.from(svg))
    .png()
    .toFile(join(dest, world, key + "-" + kind + ".png"));
}
function dims(x, y, len, txt, vertical = false) {
  group(
    "translate(" + x + " " + y + ") rotate(" + (vertical ? -90 : 0) + ")",
    () => {
      line(0, 0, len, 0, green, 1.8);
      for (const a of [0, len]) {
        line(a, -12, a, 12, green, 2);
        line(a - 5, 7, a + 5, -7, green, 2);
      }
      rect(len / 2 - 42, -17, 84, 34, paper, 0);
      label(len / 2, 9, txt, 25, green, "middle");
    },
  );
}
function vein(which) {
  const side = which === 1,
    back = which === 2,
    plan = which === 3;
  if (plan) {
    path(
      "M-22 1L-18 -9 -5 -15 12 -11 20 -6 11 -3 22 1 14 6 16 10 1 15 -15 12Z",
      tar,
    );
    for (let i = 0; i < 9; i++)
      group(
        "translate(" +
          (-4 + 3 * Math.sin(i * 2)) +
          " " +
          (i * 2.8 - 11) +
          ") skewX(-22)",
        () => {
          path(
            "M-12 2 L-8 -1 16 -2 21 0 10 2 -9 3Z",
            i === 5 ? green : shades[i % 4],
          );
          path("M-8 1L16 -2 4 1Z", i === 5 ? "#8ec9a6" : grey);
        },
      );
    wire("M-21 6 Q-2 11 -7 -12", 1.7);
    wire("M-10 7Q-6 4 18 8", 0.8);
    wire("M-7 0Q-5 -4 12 -9", 0.64);
    return;
  }
  if (side) {
    path("M-15 0L-11 -10 -8 -19 -2 -22 1 -16 6 -20 12 -7 15 0Z", tar);
    for (let i = 0; i < 8; i++)
      group(
        "translate(" +
          (i * 3.05 - 11) +
          " 0) scale(1 " +
          (0.6 + 0.43 * Math.sin(0.2 + i * 0.41)) +
          ")",
        () => {
          path(
            "M-4 0L-2 -11 1 -20 3 -16 2 -4 4 0Z",
            i === 4 ? green : shades[(i + 2) % 4],
          );
          path("M0 -2L1 -20 2 -15Z", i === 4 ? "#8ec9a6" : grey);
        },
      );
    wire("M-14 0Q-7 -15 1 -11 T14 0", 1.28);
    wire("M0 -11Q9 -15 14 -4", 0.5);
    return;
  }
  group(back ? "scale(-1 1)" : "", () => {
    path("M-22 0 L-13 -15 -8 -17 13 -21 18 -7 19 0Z", dark);
    const points = back
      ? [
          [9, 20],
          [19, 19],
          [12, 17],
          [15, 12],
          [19, 10],
          [13, 7],
          [10, 3],
        ]
      : [
          [8, 20],
          [19, 22],
          [21, 20],
          [15, 13],
          [22, 12],
          [16, 9],
          [12, 6],
        ];
    points.forEach(([x, h], i) => {
      const u = -20 + i * 2.4,
        v = -Math.max(0, 11 - i * 1.85);
      path(
        `M${u} ${Math.min(-0.7, v + 3)} l2 -5 L${x - 7} ${2 - h} ${x} ${-h} ${x - 10} ${Math.min(-0.3, 7 - h)} ${u + 9} ${Math.min(-0.5, v + 5)}Z`,
        !back && i === 2 ? green : shades[i % 4],
      );
      path(
        `M${x} ${-h} l-7 2 L${u + 2} ${v - 1}Z`,
        !back && i === 2 ? "#94c2a6" : bone,
      );
      line(u + 4, v, x - 4, 3 - h);
    });
    wire(
      back ? "M19 0Q10 -11 -3 -13 T-19 0" : "M-21 0Q-12 -13 -6 -11 T14 -16",
      1.85,
    );
    wire(back ? "M3 -12Q7 -5 -8 0" : "M-6 -11Q-13 -5 -3 0", 1.12);
    wire("M-14 -6Q-11 -17 -4 -18", 0.44);
    wire("M2 -12Q2 -9 7 -8 T20 -1", 0.48);
    for (let i = 0; i < 25; i++)
      dot(
        Math.sin(i * 7) * 18,
        -0.45 - (i % 6) * 0.36,
        0.16 + (i % 3) * 0.14,
        shades[i % 4],
      );
  });
}
function ash(view) {
  const side = view === 1,
    back = view === 2,
    plan = view === 3;
  if (plan) {
    path("M-19 -11L-7 -15 8 -11 22 0 12 10 -12 15 -22 7Z", dark);
    for (let i = 0; i < 8; i++)
      group(
        "translate(0 " +
          (i * 3 - 10) +
          ") scale(" +
          (1 - 0.02 * Math.abs(i - 3)) +
          ",1)",
        () => {
          path(
            "M-21 3Q-16 -3 0 -2 L14 -1 21 2 7 3 -4 2 -10 4Z",
            i % 2 ? red : "#684538",
          );
          path("M-19 1Q-14 -3 0 -1 L-10 0 -6 2 -12 3Z", i % 3 ? bronze : bone);
        },
      );
    return;
  }
  if (side) {
    path("M-15 0L-14 -9 -9 -21 -5 -20 -2 -22 4 -20 11 -18 15 0Z", red);
    for (let i = 0; i < 6; i++)
      group(
        "translate(" +
          (i * 4.5 - 11) +
          " 0) scale(1 " +
          (1 - 0.02 * Math.abs(i - 3)) +
          ")",
        () => {
          path(
            "M-3 0Q2 -9 -3 -17L-1 -21 3 -20Q1 -14 4 0Z",
            i % 2 ? tar : "#8e553e",
          );
          path("M-1 -20Q4 -14 2 -2 L3 -15 2 -20Z", bronze);
        },
      );
    for (let i = 0; i < 5; i++) wire("M-11 -17Q-2 -23 11 -17", 0.69 - i * 0.14);
    return;
  }
  group(back ? "scale(-1,1)" : "", () => {
    path(
      "M-22 0Q-12 -4 -19 -14 Q-12 -22 2 -21 Q-8 -19 -12 -14 Q-8 -8 11 -12 L20 -9 15 -5 22 0Z",
      dark,
    );
    for (let i = 0; i < 8; i++)
      group(
        "translate(" +
          ((i % 3) - 0.4) +
          " " +
          i * 0.63 +
          ") scale(" +
          (1 - i * 0.025) +
          " " +
          (1 - i * 0.045) +
          ")",
        () => {
          path(
            "M-20 -13Q-9 -9 -2 -12 L11 -14 7 -12 20 -12 17 -10 9 -8 -8 -6 -17 -7Z",
            i % 2 ? red : "#59362f",
          );
          path(
            "M-8 -8L-4 -11 8 -12 4 -11 19 -12 11 -10Z",
            i % 2 ? bronze : grey,
          );
        },
      );
    for (let i = 0; i < 5; i++)
      group(
        "translate(" + -i * 0.82 + " 0) scale(1 " + (1 - i * 0.069) + ")",
        () => {
          path(
            back
              ? "M-17 0Q-21 -21 -4 -22L3 -21Q-13 -17 -4 0Z"
              : "M-17 0 Q-13 -6 -17 -14 Q-11 -22 2 -22 L-3 -20 4 -19 Q-10 -18 -9 -12 Q-6 -4 -14 0Z",
            i % 2 ? "#83412c" : red,
          );
          path("M-17 -14Q-12 -22 2 -22L-7 -19 -9 -17Z", i % 2 ? bronze : bone);
          path("M-15 -14Q-9 -18 -4 -18L-12 -13Z", dark);
        },
      );
    for (let i = 0; i < 19; i++)
      path(
        `M${Math.sin(i * 2) * 19} ${(-i % 4) * 0.45}l3 -1 -1 1Z`,
        i % 3 ? red : bone,
      );
  });
}
function surf(view) {
  const side = view === 1,
    back = view === 2,
    plan = view === 3;
  if (plan) {
    path(
      "M-22 -1L-16 -11Q-2 -17 15 -12L21 -7 13 4 18 11 -9 15 -18 9Z",
      "#905957",
    );
    for (let i = 0; i < 6; i++)
      group(
        "translate(-2 " +
          (i * 4.4 - 11) +
          ") scale(" +
          (1 - 0.035 * Math.abs(i - 3)) +
          " 1)",
        () => {
          path(
            "M-19 0Q-10 -4 6 -2L20 -1 3 0 17 1Q-9 6 -19 0Z",
            i % 2 ? bone : "#af937d",
          );
          dot(8, 1, 2.4, dark, 0.78);
          wire("M-12 0Q0 3 20 -1", 0.36);
        },
      );
    return;
  }
  if (side) {
    path(
      "M-15 0L-14 -13Q-7 -24 7 -21 Q14 -14 15 0L12 0Q8 -19 0 -17 T-12 0Z",
      bone,
    );
    for (let i = 0; i < 5; i++)
      group(
        "translate(" +
          (i * 5 - 10) +
          " 0) scale(1 " +
          (1 - 0.07 * Math.abs(i - 2)) +
          ")",
        () => {
          path("M-5 0Q0 -6 -4 -17L0 -19Q5 -9 4 0Q1 -16 -5 0Z", "#905957");
          wire("M-3 -17Q2 -21 4 -17", 1.32);
        },
      );
  } else
    group(back ? "scale(-1 1)" : "", () => {
      if (back) path("M-22 0 Q-17 -24 4 -21 L15 -16Q-3 -17 16 0Z", "#a9786b");
      for (let i = 0; i < 5; i++)
        group(
          "translate(" +
            -3.47 * i +
            " 0) scale(" +
            (1 - i * 0.067) +
            " " +
            (1 - i * 0.064) +
            ")",
          () => {
            path(
              "M-6 0Q-11 -24 11 -21L17 -17Q-1 -20 1 -12C2 -4 18 -8 22 0Q14 -4 12 0C7 -6 -3 -11 -6 0Z",
              "#925955",
            );
            dot(1, -8, 1.29, back ? tar : paper, 1.98);
            wire("M-5 0Q-1 -13 7 -5T21 0", 0.61, "#bc8374");
            wire("M-5 -3Q-8 -23 11 -21L17 -17", 1.29, i % 2 ? bone : "#a89076");
            for (let t = 0; t < 6; t++)
              line(3 + t * 1.8, -19, 2 + t * 1.8, -16 + (t % 3), bronze, 0.14);
          },
        );
    });
  for (let i = 0; i < 25; i++) {
    const x = Math.sin(i) * 11 - 1,
      y = -19 - (i % 5) * 0.5 + x * x * 0.034;
    dot(x, y, 0.69, bone);
    dot(x, y - 0.26, 0.39, tar, 0.25);
  }
}
function screen(view) {
  if (view === 3) {
    rect(-8, -7, 16, 14, bronze);
    rect(-7.7, -6.2, 15.4, 12.4, green);
    for (const s of [1, -1])
      group("scale(" + s + " 1)", () => {
        path("M3 -6Q13 -13 16 -4Q20 8 9 9L5 7Z", bronze);
        path("M6 -5Q13 -11 15 -4Q19 7 9 8L6 6Z", dark);
        for (let i = 0; i < 17; i++)
          group("translate(6 0) rotate(" + (i * 10 - 80) + ")", () =>
            wire("M2 0H" + (7.6 + 2 * Math.sin(i / 5)), 0.46, grey),
          );
        wire("M6 -5 Q12 0 6 5", 1.38, green);
        for (let j = -1; j < 2; j += 2) {
          dot(12, j * 7, 0.5);
          rect(3, j * 6 - 0.7, 1.2, 1.4, tar);
          dot(3.6, j * 6, 0.25);
        }
      });
    return;
  }
  const x = view === 1 ? 9 : 17;
  rect(-x, -1.7, x * 2, 1.7, tar);
  rect(-x, -1.85, x * 2, 0.42, bronze);
  for (let i = -x; i < x; i += 0.88) line(i, -1.2, i + 0.3, -0.24, grey, 0.24);
  if (view === 2) wire("M-12 -1V-2.5 H12 V-1", 0.81, green);
  else path(`M${2 - x} -2.4H-5L-3 -.9H3L5 -2.4H${x - 2}V-1H${2 - x}Z`, green);
  for (const x1 of [2 - x, -4.7, 4.7, x - 2]) {
    rect(x1 - 0.46, -3, 0.92, 3, bronze);
    dot(x1, -1.4, 0.26);
  }
}
function tripod(view) {
  if (view === 3) {
    dot(0, 0, 8, tar);
    around(
      3,
      () => {
        path("M-5 -5L-4 -15 4 -15 5 -5Z", red);
        dot(0, -13, 4.4, red, 4);
        dot(0, -13, 3.95, bone, 3.72);
        dot(0, -13, 1.78, "#ae805d", 1.54);
        for (let i = -3; i <= 3; i++)
          line(i, -16 + Math.abs(i) * 0.3, i * 0.7, -14, red, 0.1);
        path("M-4 -16L-2 -15 -2 -14 -1 -13.6", "none", tar);
      },
      180,
    );
    around(12, (i) =>
      path("M-1.87 -7.7L-1.4 -5.95H1.4L1.87 -7.7Z", i % 2 ? red : bronze),
    );
    dot(0, 0, 5.9, paper);
    return;
  }
  const cup = (x, s) =>
    group("translate(" + x + " 0) scale(" + s + " 1)", () => {
      path("M-4 -4Q-4 -1 -2 0H2Q4 -1 4 -4Q0 -2 -4 -4Z", red);
      for (let i = -3; i <= 3; i++) line(i, -3, i * 0.6, -0.2, bronze, 0.24);
      path("M-4 -4L-1 -3.6 0 -3 2 -3.7 4 -4Q0 -.75 -4 -4Z", bone);
      path("M-3 -4L-2 -2 -1.5 -2 -1.75 -.4");
    });
  if (view === 2) cup(0, 1);
  cup(view === 1 ? -11 : -12, 0.94);
  rect(-10, -1.36, 20, 1.36, red);
  for (let i = 0; i < 7; i++)
    rect(-8 + i * 2.27, -1.96, 2.2, 0.85, i % 2 ? bronze : red);
  if (view === 1) {
    cup(-4, 0.98);
    cup(12, 0.9);
  } else cup(12, 0.94);
  if (!view) cup(0, 1.21);
}
function seine(view) {
  if (view === 3) {
    for (const a of [-1, 1])
      group("scale(" + a + " 1)", () => {
        for (let i = 0; i < 7; i++)
          wire("M" + i * 1.94 + " -" + (14 - i * 0.8) + "l-5 7", 0.16, bronze);
        for (let i = -3; i < 5; i++)
          wire(
            "M" + i * 2.6 + " -" + (14 - Math.abs(i) * 0.74) + "l6 7",
            0.15,
            bronze,
          );
        for (let i = -2; i < 6; i++) {
          line(11, i * 1.7, 16, i * 1.7 - 4, bronze, 0.22);
          line(11, i * 1.7, 15, i * 1.7 + 4, bronze, 0.22);
        }
        wire("M0 -14Q17 -14 16 3Q16 11 6 14", 1.97, green);
        wire("M0 -12 Q17 -11 13 6L7 12", 0.32, bronze);
        for (let i = 0; i < 6; i++)
          group(
            "translate(" +
              [3, 10, 14, 16, 15, 11][i] +
              " " +
              [-13.7, -12, -8, 0, 7, 11.8][i] +
              ") rotate(" +
              i * 29 +
              ")",
            () => {
              for (let j = -1; j <= 1; j++)
                wire("M" + 0.43 * j + " -1.2v2.4", 0.24, bronze);
            },
          );
        dot(8, -9, 1.6, bronze);
        dot(12, 4, 0.87, tar);
      });
    return;
  }
  const x = view === 1 ? 14 : 16;
  for (let i = -x; i < x - 3; i += 2.8) {
    wire("M" + i + " -4L" + (i + 4) + " 0", 0.16, bronze);
    wire("M" + i + " 0L" + (i + 4) + " -4", 0.16, bronze);
  }
  dot(-8, -3.5, 1.5, bronze);
  dot(7, -2.4, 1.1, bronze);
  if (!view) {
    wire("M-16 -4Q-12 0 -7 -.7 M16 -4L7 -1", 1.89, green);
    wire("M-16 -4.5Q-6 -2 0 -4T16 -4", 0.51);
  } else
    wire("M-" + x + " -2L-10 -2.3Q-3 -4 2 -3T" + x + " -1.82", 2.06, green);
  for (let i = -x; i <= x; i += 5.2) {
    wire("M" + i + " -4L" + (i + 0.6) + " 0", 0.36, bronze);
    dot(i, -0.3, 0.46, tar);
  }
}
function gauges(view, vent) {
  if (view === 3) {
    if (vent) {
      dot(0, 0, 25, tar);
      around(6, () => {
        for (let j = 0; j < 4; j++)
          for (let k = 0; k < 6; k++)
            group("rotate(" + (14 + k * 6 + (j % 2) * 2) + ")", () => {
              let r = -24.8 + 2.44 * j;
              path(
                `M${r * 0.051} ${r} h${-r * 0.102}l-.14 2.35h${r * 0.102 + 0.28}Z`,
                j === 2 ? bone : k % 3 ? red : "#b36645",
              );
            });
        for (let j = 0; j < 3; j++)
          wire("M-2.9 " + (-17 - j * 2.6) + "q2.9 -1.1 5.8 0", 0.77, grey);
        for (const s of [1, -1])
          wire("M" + s * 2.4 + " -14L" + s * 4.5 + " -24", 0.65, bronze);
        path("M-6.8 -12L-7.68 -13.6 7.68 -13.6 6.8 -12Z", grey);
        dot(0, -14.7, 0.47);
      });
      dot(0, 0, 13.5, paper);
      return;
    }
    around(2, () => {
      for (let i = 0; i < 18; i++)
        group("rotate(" + (17 + 8 * i) + ")", () => {
          path(
            "M-.92 -14L-1.68 -25 1.68 -25 .92 -14Z",
            i % 2 ? "#8c7359" : "#625442",
          );
          path(
            "M-1.41 -21L-1.61 -24 1.61 -24 1.41 -21Z",
            i % 5 === 4 ? red : bone,
          );
          line(0, -24, 0, -22);
          line(0.64, -24, 0.64, -23);
          line(-0.64, -24, -0.64, -23);
          dot(0, -15, 0.24, bronze);
        });
      for (const i of [42, 138])
        group("rotate(" + i + ")", () => {
          dot(0, -22, 1.58, tar);
          dot(0, -22, 1.12, bronze);
          wire("M0 -22V-19", 0.77, green);
        });
    });
    return;
  }
  rect(-25, -1.28, 50, 1.28, tar);
  for (let i = -25; i < 25; i += 2.5)
    rect(i, -1.85, 2.45, 1.32, vent ? (i % 5 === 0 ? red : bronze) : grey);
  if (vent) {
    for (const a of view === 1 ? [0, -21, 21] : [-12, 12]) {
      rect(a - 3, -1.74, 6, 1.74, ink);
      wire("M" + (a - 4) + " -1.8h8", 0.4, grey);
      for (let j = -1; j <= 1; j++)
        line(a + j * 1.4, -1.5, a + j * 1.4, 0, grey, 0.51);
    }
  } else {
    if (view !== 1) rect(-5, -2.1, 10, 2.1, paper, 0);
    for (const a of [-16, 16]) {
      wire(
        "M" + a + " -1v-4.6q0 -1 1 -1h" + (a < 0 ? 1 : -3) + "v.6",
        0.86,
        bronze,
      );
      rect(a - 1.22, -2.83, 2.44, 0.6, tar);
      rect(a - 0.74, -4.2, 1.48, 0.61, green);
    }
    for (let i = -24; i < 24; i += 2)
      if (view === 1 || Math.abs(i + 1) > 5)
        rect(i, -2.11, 2, 0.72, i % 8 ? bone : red);
  }
}
function shoe(view) {
  if (view === 3) {
    for (const s of [-1, 1])
      group("scale(" + s + " 1)", () => {
        for (let j = 0; j < 3; j++)
          wire(
            `M0 ${-22 + j * 2} Q${22 - j * 2} ${-23 + j * 2} ${22 - j * 2} -4L${22 - 2 * j} 21`,
            1.98,
            j === 1 ? tar : green,
          );
        path("M17 15H23 V20L20 24H18L17 21Z", bronze);
        for (let i = 0; i < 4; i++)
          group(
            "translate(" +
              [20, 20, 18, 8][i] +
              " " +
              [9, -3, -15, -21][i] +
              ") rotate(" +
              [0, 0, -33, -69][i] +
              ")",
            () => {
              rect(-3, -1.1, 6, 2.2, i % 2 ? bronze : red);
              for (let a = -2; a <= 2; a += 2) dot(a, 0, 0.32);
            },
          );
      });
    rect(-4, -23, 8, 7, tar);
    dot(0, -19.5, 3, bronze);
    dot(0, -19.5, 2.1, green);
    dot(0, -19.5, 1, bronze);
    wire("M18 23V-2 Q19 -16 3 -19", 0.83, "#735542");
    return;
  }
  if (view === 1) {
    wire("M-22 -2H22", 3.38, green);
    for (let i = -20; i < 22; i += 9)
      rect(i, -3.85, 1.42, 3.85, i % 2 ? bronze : red);
    path("M18 0V-3.7L24 -2 23 0Z", bronze);
  } else {
    rect(-23, -2.71, 46, 2.71, green);
    for (const s of [-1, 1])
      group("scale(" + s + " 1)", () => {
        rect(16, -3.65, 7, 3.65, view === 2 ? green : bronze);
        for (let i = 0; i < 3; i++) dot(17 + i * 2.33, -1.54, 0.33);
        rect(12, -3, 1.2, 3, red);
      });
  }
  group("translate(" + (view === 1 ? -19 : 0) + " 0)", () => {
    rect(-3, -6, 6, 4, tar);
    rect(-3.5, -7, 7, 1, bronze);
    rect(-2, -5.5, 4, 2.5, green);
    rect(-3, -3.7, 6, 0.83, bronze);
  });
}
function draw(item, view) {
  const index = ["grove", "kilns", "soundings"].indexOf(item.world);
  if (item.key === "outcrop") [vein, ash, surf][index](view);
  if (item.key === "cradle") [screen, tripod, seine][index](view);
  if (item.key === "apron")
    index === 2 ? shoe(view) : gauges(view, index === 1);
}
const notes = {
  crossing: [
    "贯通两岸",
    "左右引坡各 96，中跨 96。",
    "桥面标高 46，梁底净空 41。",
    "实线标出桥台，留白供桥下横穿。",
  ],
  supply: [
    "贴近补给掩体",
    "长边沿补给线安放。",
    "覆盖高度按各地物资的堆放方式确定。",
    "短边允许转身，背面也要能读出装载方式。",
  ],
  looseCover: [
    "手放低掩体",
    "以落点为中心，方足四边各离中心 12。",
    "可从四面绕行，顶缘维持低位。",
    "完整底面贴地，无墙体连接件。",
  ],
  outcrop: [
    "嵌入阻挡岩",
    "主岩体保留原有足迹，岩冠随岩顶缩放。",
    "零线是接缝，埋脚藏在岩体里。",
    "侧视开口不提供穿过岩体的路径。",
  ],
  cradle: [
    "收容待翻物",
    "中心留给翻找物和原有的开合动作。",
    "底座随物堆的朝向与外形一同变化。",
    "不以底座形状提示堆内的物资。",
  ],
  apron: [
    "固定撤离信标",
    "中心保留原信标。",
    "通行面压低，外沿露出定位件。",
    "内孔和前方留空，避免遮挡光源。",
  ],
};
for (const [i, item] of catalog.entries()) {
  const { name, world, key, place, role, detail, field, w, d, h } = item;
  if (process.argv[3] && process.argv[3] !== world) continue;
  const no = String(i + 1).padStart(2, "0");
  const title = place + "   /   " + role + "      " + name;
  if (field) {
    begin(title, "正交设计稿     /     正 · 右 · 背 · 俯", no);
    const k = Math.min(829 / w, 412 / d, 403 / h);
    for (let j = 0; j < 4; j++) {
      const x = 564 + 1060 * (j % 2),
        y = 470 + 568 * Math.floor(j / 2),
        a = (j === 1 ? d : w) * k,
        b = (j === 3 ? d : h) * k;
      label(
        x - 448,
        y - 235,
        [
          "A    正面  /  朝向来客",
          "B    右侧  /  前缘在左",
          "C    背面  /  对岸",
          "D    俯视  /  前缘在下",
        ][j],
        26,
        green,
      );
      const base = y + (j === 3 ? 0 : b * 0.5);
      if (j !== 3) line(x - 446, base, x + 446, base, ink, 1.8);
      group("translate(" + x + " " + base + ") scale(" + k + ")", () =>
        draw(item, j),
      );
      dims(x - a * 0.5, y + b * 0.5 + 36, a, j === 1 ? d : w);
      if (j === 3 || j === 0)
        dims(x - a * 0.5 - 45, y + b * 0.5, b, j === 3 ? d : h, true);
    }
    line(1095, 160, 1095, 1336, ink, 1.1);
    line(36, 758, 2164, 758, ink, 1.1);
    line(36, 1336, 2164, 1336, ink, 1.3);
    label(96, 1380, detail, 26);
    label(2092, 1380, "设计单位    /    四图等比", 24, green, "end");
    await finish(world, key, "views");
  }
  const [use, ...desc] = notes[key];
  begin(title, "尺寸详图      /      地图装配", no);
  label(110, 250, "01    标准件外廓  ·  正视", 29, green);
  const k = Math.min(1120 / w, 432 / Math.max(h, 31.375)),
    height = h * k;
  const width = w * k,
    base = 777,
    cx = 753,
    a = cx - width / 2;
  if (field) {
    group("translate(" + cx + " " + base + ") scale(" + k + ")", () =>
      draw(item, 0),
    );
  } else if (key === "crossing") {
    group("translate(" + cx + " " + base + ") scale(" + k + ")", () => {
      path("M-144 0L-48 -46H48L144 0H48V-41H-48V0Z", grey, ink, 0.55);
      path("M-144 0L-48 -46H48L144 0", "none", green, 1.8);
      for (const s of [1, -1])
        group("scale(" + s + " 1)", () => {
          for (let i = 1; i < 12; i++)
            line(48 + i * 8, 0, 48 + i * 8, -45 + i * 3.77, tar, 0.27);
        });
    });
    dims(cx - 48 * k, base + 36, 96 * k, 96);
    dims(cx, base, k * 41, 41, true);
  } else {
    rect(a, base - height, width, height, "#b4b4a7", 2);
    for (let i = 10; i < width; i += 15)
      line(
        a + i,
        base,
        a + Math.min(width, i + height),
        base - Math.min(width - i, height),
        grey,
        1.5,
      );
    label(
      cx,
      base - height * 0.5,
      role + "占地内的遮挡范围",
      26,
      ink,
      "middle",
    );
  }
  line(90, base, 1430, base, ink, 2.3);
  dims(a, base + 89, width, w);
  dims(a - 42, base, height, h, true);
  const px = key === "crossing" ? cx - 28 * k : cx + width / 2 + 105;
  group("translate(" + px + " " + base + ") scale(" + k + ")", () => {
    path(
      "M-3 0L-2 -16 -4 -13 -5 -16 -3 -28 -1 -29H1L4 -27 5 -16 4 -14 2 -17 3 0H1L0 -12 -1 0Z",
      green,
    );
    dot(0, -31, 2.1, green, 2.5);
  });
  line(px - 57, base - 31.375 * k, px + 57, base - 31.375 * k, red, 2);
  label(px, base + 39, "眼高", 21, red, "middle");
  const end = key === "crossing" ? 160 : 368,
    z = Math.min(470 / w, end / d);
  label(1510, 250, "02    俯视占地", 29, green);
  const l = 1810 - (w * z) / 2,
    t = 527 - (d * z) / 2;
  rect(l, t, w * z, d * z, "#ded9c9", 2);
  if (field) group("translate(1810 527) scale(" + z + ")", () => draw(item, 3));
  else if (key === "crossing") {
    for (const x of [-1, 1])
      rect(1810 + x * 96 * z - 48 * z, t, 96 * z, d * z, grey, 1.3);
  }
  line(l - 22, 527, l + w * z + 22, 527, red, 1.3);
  line(1810, t - 22, 1810, t + d * z + 22, red, 1.3);
  dims(l, t + d * z + 56, w * z, w);
  dims(l - 32, t + d * z, d * z, d, true);
  label(1810, 866, "+ V      前缘", 24, red, "middle");
  line(36, 934, 2164, 934, ink, 1.4);
  label(105, 1025, "03    " + use, 33, green);
  desc.forEach((s, j) => label(104, 1110 + j * 63, s, 32));
  label(
    1300,
    1025,
    "标称宽度  ×  深度  /  " + (key === "crossing" ? "桥面" : "高度"),
    29,
    green,
  );
  label(1300, 1138, w + "  ×  " + d + "    /    " + h, 61);
  label(1300, 1240, "单位与地图一致。眼高按 31.375 标注。", 29, red);
  label(105, 1368, detail, 28, ink);
  await finish(world, key, "dimensions");
}
