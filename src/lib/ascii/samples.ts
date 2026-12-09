export interface SamplePreset {
  id: string;
  name: string;
  description: string;
  defaultTitle: string;
  defaultSubtitle: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "catlights",
    name: "Mèo Noel",
    description: "Mèo trắng nơ đỏ bên cây thông & cửa sổ tuyết rơi",
    defaultTitle: "Merry Christmas",
    defaultSubtitle: "Chúc bạn một mùa Giáng Sinh an lành & ấm áp ✨",
  },
  {
    id: "xmastree",
    name: "Cây Thông Vàng",
    description: "Cây thông phát sáng với ngôi sao và đèn màu",
    defaultTitle: "Happy Holidays",
    defaultSubtitle: "Ánh sáng ấm áp cho mùa lễ hội rực rỡ 🎄",
  },
  {
    id: "snowman",
    name: "Người Tuyết",
    description: "Người tuyết khăn đỏ dưới bầu trời sao lung linh",
    defaultTitle: "Warm Wishes",
    defaultSubtitle: "Gửi tặng bạn chút hơi ấm mùa đông ❄️",
  },
];

export function generateSampleDataUrl(id: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#04060d";
  ctx.fillRect(0, 0, 360, 360);

  if (id === "catlights") {
    // Window backdrop
    ctx.strokeStyle = "#3b4c72";
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 34, 155, 190);
    ctx.beginPath();
    ctx.moveTo(101, 34);
    ctx.lineTo(101, 224);
    ctx.moveTo(24, 129);
    ctx.lineTo(179, 129);
    ctx.stroke();

    // Snowflakes in window
    ctx.fillStyle = "#cbd5f5";
    for (let i = 0; i < 24; i++) {
      const sx = 32 + ((i * 53) % 138);
      const sy = 44 + ((i * 37) % 170);
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 2) + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Christmas tree on right
    const treeLayers = [
      [280, 65, 232, 140, 328, 140],
      [280, 105, 220, 195, 340, 195],
      [280, 155, 206, 265, 354, 265],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of treeLayers) {
      ctx.fillStyle = "#1f6f3c";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    }
    // Star on tree
    ctx.fillStyle = "#ffd966";
    ctx.beginPath();
    ctx.arc(280, 56, 12, 0, Math.PI * 2);
    ctx.fill();

    // Fairy lights on tree
    const lightColors = ["#ff4d6d", "#ffd166", "#4cc9f0", "#80ed99"];
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = lightColors[i % lightColors.length];
      const lx = 240 + ((i * 29) % 85);
      const ly = 90 + ((i * 23) % 165);
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cute Cat Body & Head
    ctx.fillStyle = "#d8dce6";
    ctx.beginPath();
    ctx.ellipse(165, 275, 58, 65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail
    ctx.strokeStyle = "#cbd2e0";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(212, 315);
    ctx.bezierCurveTo(260, 310, 265, 260, 238, 245);
    ctx.stroke();

    // Cat Head
    ctx.fillStyle = "#e6e9f2";
    ctx.beginPath();
    ctx.ellipse(165, 165, 62, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.beginPath();
    ctx.moveTo(114, 136);
    ctx.lineTo(122, 82);
    ctx.lineTo(150, 120);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(216, 136);
    ctx.lineTo(208, 82);
    ctx.lineTo(180, 120);
    ctx.closePath();
    ctx.fill();

    // Inner pink ears
    ctx.fillStyle = "#f2a2b4";
    ctx.beginPath();
    ctx.moveTo(122, 130);
    ctx.lineTo(126, 98);
    ctx.lineTo(144, 122);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(208, 130);
    ctx.lineTo(204, 98);
    ctx.lineTo(186, 122);
    ctx.closePath();
    ctx.fill();

    // Big glowing green eyes
    for (const ex of [142, 188]) {
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.ellipse(ex, 165, 14, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b111e";
      ctx.beginPath();
      ctx.ellipse(ex, 165, 7, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex - 4, 160, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nose & mouth
    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.arc(165, 184, 4, 0, Math.PI * 2);
    ctx.fill();

    // Red festive bow
    ctx.fillStyle = "#ef233c";
    ctx.beginPath();
    ctx.moveTo(165, 224);
    ctx.lineTo(138, 210);
    ctx.lineTo(138, 238);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(165, 224);
    ctx.lineTo(192, 210);
    ctx.lineTo(192, 238);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff4d6d";
    ctx.beginPath();
    ctx.arc(165, 224, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "xmastree") {
    // Trunk
    ctx.fillStyle = "#7c4a2d";
    ctx.fillRect(160, 286, 40, 48);

    // Tree tiers
    const tiers = [
      [180, 48, 120, 125, 240, 125],
      [180, 95, 95, 190, 265, 190],
      [180, 150, 70, 260, 290, 260],
      [180, 210, 50, 300, 310, 300],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of tiers) {
      ctx.fillStyle = "#1b7a43";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    }

    // Golden star
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.arc(180, 42, 16, 0, Math.PI * 2);
    ctx.fill();

    // Ornaments
    const colors = ["#ff4d6d", "#ffd166", "#4cc9f0", "#f72585"];
    for (let i = 0; i < 24; i++) {
      const row = Math.floor(i / 4);
      const y = 105 + row * 34;
      const spread = 28 + row * 18;
      const x = 180 + ((i % 4) - 1.5) * (spread * 0.65);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Snowman
    ctx.fillStyle = "#dbeafe";
    ctx.beginPath();
    ctx.arc(180, 268, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(180, 178, 45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(180, 110, 32, 0, Math.PI * 2);
    ctx.fill();

    // Hat
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(142, 80, 76, 8);
    ctx.fillRect(156, 44, 48, 38);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(156, 72, 48, 8);

    // Scarf
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(146, 134, 68, 14);
    ctx.fillRect(192, 144, 16, 42);

    // Eyes & carrot nose
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(168, 105, 4, 0, Math.PI * 2);
    ctx.arc(192, 105, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(180, 112);
    ctx.lineTo(206, 117);
    ctx.lineTo(180, 122);
    ctx.closePath();
    ctx.fill();

    // Stars
    ctx.fillStyle = "#fde68a";
    for (let i = 0; i < 18; i++) {
      const sx = 24 + ((i * 67) % 315);
      const sy = 20 + ((i * 41) % 120);
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 2) + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas.toDataURL("image/jpeg", 0.88);
}
