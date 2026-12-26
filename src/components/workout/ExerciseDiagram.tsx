import type { ReactNode } from 'react';
import type { Exercise } from '../../domain/schemas.js';

interface ExerciseDiagramProps {
  exercise: Exercise;
}

interface DiagramMeta {
  title: string;
  alignmentCue: string;
  cleanCue: string;
  svg: ReactNode;
}

function Floor({ y = 148, x1 = 16, x2 = 344 }: { y?: number; x1?: number; x2?: number }) {
  return (
    <line
      x1={x1}
      y1={y}
      x2={x2}
      y2={y}
      stroke="var(--border-strong)"
      strokeWidth={2.5}
      strokeLinecap="round"
    />
  );
}

function Wall({ x, y1 = 16, y2 = 148 }: { x: number; y1?: number; y2?: number }) {
  return (
    <g>
      <line
        x1={x}
        y1={y1}
        x2={x}
        y2={y2}
        stroke="var(--border-strong)"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1={x + 4}
        y1={y1 + 6}
        x2={x + 4}
        y2={y2 - 4}
        stroke="var(--muted)"
        strokeWidth={1}
        strokeDasharray="3 5"
        opacity={0.45}
      />
    </g>
  );
}

function PullupBar({ x1 = 36, x2 = 156, y = 32 }: { x1?: number; x2?: number; y?: number }) {
  return (
    <line
      x1={x1}
      y1={y}
      x2={x2}
      y2={y}
      stroke="var(--muted)"
      strokeWidth={5}
      strokeLinecap="round"
    />
  );
}

function Parallettes({ x, y = 148, width = 34, height = 14 }: { x: number; y?: number; width?: number; height?: number }) {
  return (
    <path
      d={`M${x} ${y} L${x} ${y - height} L${x + width} ${y - height} L${x + width} ${y}`}
      fill="none"
      stroke="var(--muted)"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function StepDivider() {
  return (
    <g>
      <line
        x1={180}
        y1={16}
        x2={180}
        y2={156}
        stroke="var(--border-strong)"
        strokeWidth={1.2}
        strokeDasharray="4 4"
        opacity={0.7}
      />
      <circle cx={180} cy={84} r={9} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.5} />
      <path
        d="M177 84 L183 84 M180.5 81 L183.5 84 L180.5 87"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function StepBadge({ x, y = 16, text, accent = false }: { x: number; y?: number; text: string; accent?: boolean }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fill={accent ? 'var(--accent)' : 'var(--muted)'}
      fontSize={9.5}
      fontWeight={800}
      letterSpacing="0.04em"
    >
      {text}
    </text>
  );
}

function Limb({
  x1,
  y1,
  x2,
  y2,
  thick = false,
  muted = false,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thick?: boolean;
  muted?: boolean;
}) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={muted ? 'var(--muted)' : 'var(--ink)'}
      strokeWidth={thick ? 6.5 : 4.2}
      strokeLinecap="round"
    />
  );
}

function Head({ cx, cy, r = 7.5 }: { cx: number; cy: number; r?: number }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill="var(--surface)"
      stroke="var(--ink)"
      strokeWidth={2.5}
    />
  );
}

function Joint({
  cx,
  cy,
  tone = 'skill',
  r = 3.6,
}: {
  cx: number;
  cy: number;
  tone?: 'accent' | 'skill' | 'ok' | 'warn';
  r?: number;
}) {
  const fill =
    tone === 'accent'
      ? 'var(--accent)'
      : tone === 'ok'
        ? 'var(--ok)'
        : tone === 'warn'
          ? 'var(--warn)'
          : 'var(--skill)';
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke="var(--surface)" strokeWidth={1.4} />;
}

function Label({
  x,
  y,
  text,
  tone = 'accent',
  anchor = 'middle',
  size = 9,
}: {
  x: number;
  y: number;
  text: string;
  tone?: 'accent' | 'skill' | 'ok' | 'warn' | 'danger' | 'muted';
  anchor?: 'start' | 'middle' | 'end';
  size?: number;
}) {
  const color =
    tone === 'accent'
      ? 'var(--accent)'
      : tone === 'skill'
        ? 'var(--skill)'
        : tone === 'ok'
          ? 'var(--ok)'
          : tone === 'warn'
            ? 'var(--warn)'
            : tone === 'danger'
              ? 'var(--danger)'
              : 'var(--muted)';
  return (
    <text x={x} y={y} textAnchor={anchor} fill={color} fontSize={size} fontWeight={800}>
      {text}
    </text>
  );
}

function BeltWeight({ cx, y }: { cx: number; y: number }) {
  return (
    <g>
      <line x1={cx} y1={y - 10} x2={cx} y2={y} stroke="var(--accent)" strokeWidth={2} />
      <rect
        x={cx - 11}
        y={y}
        width={22}
        height={16}
        rx={4}
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth={1.8}
      />
      <circle cx={cx} cy={y + 8} r={2.2} fill="var(--accent)" />
    </g>
  );
}

function buildSpecificDiagram(id: string): DiagramMeta | null {
  // =========================================================================
  // WARMUP & MOBILITY (6)
  // =========================================================================
  if (id === 'warmup-wrist-prep') {
    return {
      title: 'Mobilité poignets en quadrupédie',
      alignmentCue: 'Paumes collées, base de l’index ancrée, coudes tendus',
      cleanCue: 'Inclinaisons progressives avant / arrière puis dos des mains',
      svg: (
        <>
          <Floor y={142} />
          <StepDivider />
          <StepBadge x={90} text="1. PAUMES À PLAT" />
          {/* Kneeling forward lean */}
          <Limb x1={38} y1={138} x2={68} y2={138} />
          <Limb x1={68} y1={138} x2={72} y2={104} />
          <Limb x1={72} y1={104} x2={122} y2={100} thick />
          <Limb x1={122} y1={100} x2={132} y2={140} />
          <Head cx={136} cy={88} r={6.5} />
          <path d="M108 82 L134 82 M129 78 L134 82 L129 86" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={118} y={74} text="Lean doux" tone="accent" />
          <Joint cx={132} cy={140} tone="accent" r={4.5} />
          <Joint cx={122} cy={100} tone="skill" />

          <StepBadge x={270} text="2. DOS DES MAINS" accent />
          <Limb x1={212} y1={138} x2={242} y2={138} />
          <Limb x1={242} y1={138} x2={246} y2={104} />
          <Limb x1={246} y1={104} x2={292} y2={102} thick />
          <Limb x1={292} y1={102} x2={290} y2={140} />
          <Head cx={308} cy={90} r={6.5} />
          <path d="M276 140 L294 140" stroke="var(--warn)" strokeWidth={3.5} strokeLinecap="round" />
          <Label x={278} y={160} text="Bras tendus · 0 douleur" tone="ok" />
          <Joint cx={290} cy={140} tone="warn" r={4.5} />
          <Joint cx={292} cy={102} tone="skill" />
        </>
      ),
    };
  }

  if (id === 'warmup-scap-cars-band') {
    return {
      title: 'Pull-Aparts & Dislocates élastique',
      alignmentCue: 'Coudes tendus, côtes fermées, épaules basses',
      cleanCue: 'Pause 1 s omoplates serrées en fin de geste',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. PULL-APART" />
          {/* Front view person */}
          <Head cx={90} cy={46} r={8} />
          <Limb x1={90} y1={56} x2={90} y2={108} thick />
          <Limb x1={90} y1={108} x2={76} y2={146} />
          <Limb x1={90} y1={108} x2={104} y2={146} />
          {/* Arms stretched wide */}
          <Limb x1={90} y1={68} x2={42} y2={68} />
          <Limb x1={90} y1={68} x2={138} y2={68} />
          {/* Band */}
          <line x1={42} y1={68} x2={138} y2={68} stroke="var(--accent)" strokeWidth={3} strokeDasharray="5 3" />
          <path d="M62 84 L38 84 M43 80 L38 84 L43 88 M118 84 L142 84 M137 80 L142 84 L137 88" fill="none" stroke="var(--skill)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={90} y={162} text="Écarter bras tendus" tone="skill" />
          <Joint cx={42} cy={68} tone="accent" />
          <Joint cx={138} cy={68} tone="accent" />

          <StepBadge x={270} text="2. DISLOCATE" accent />
          <Head cx={270} cy={52} r={8} />
          <Limb x1={270} y1={62} x2={270} y2={112} thick />
          <Limb x1={270} y1={112} x2={256} y2={146} />
          <Limb x1={270} y1={112} x2={284} y2={146} />
          <Limb x1={270} y1={72} x2={232} y2={38} />
          <Limb x1={270} y1={72} x2={308} y2={38} />
          <line x1={232} y1={38} x2={308} y2={38} stroke="var(--accent)" strokeWidth={3} strokeDasharray="5 3" />
          <path d="M226 58 Q270 10 314 58" fill="none" stroke="var(--ok)" strokeWidth={1.6} strokeDasharray="3 3" />
          <Label x={270} y={162} text="Arc lent avant ↔ arrière" tone="ok" />
          <Joint cx={232} cy={38} tone="accent" />
          <Joint cx={308} cy={38} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'warmup-scap-cars-floor') {
    return {
      title: 'Scapular Push-Ups au sol',
      alignmentCue: 'Bras strictement tendus 180°, bassin neutre',
      cleanCue: 'Seules les omoplates bougent : serrer → repousser fort',
      svg: (
        <>
          <Floor y={140} />
          <StepDivider />
          <StepBadge x={90} text="1. RÉTRACTION" />
          <Limb x1={30} y1={138} x2={118} y2={106} thick />
          <Limb x1={118} y1={106} x2={122} y2={138} />
          <Head cx={136} cy={98} r={6.5} />
          <path d="M114 78 L114 96 M110 91 L114 96 L118 91" fill="none" stroke="var(--warn)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={90} y={70} text="Omoplates pincées" tone="warn" />
          <Joint cx={118} cy={106} tone="warn" r={4.2} />
          <Joint cx={122} cy={138} tone="skill" />

          <StepBadge x={270} text="2. PROTRACTION" accent />
          <Limb x1={210} y1={138} x2={298} y2={92} thick />
          <path d="M268 106 Q292 80 308 98" fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" />
          <Limb x1={298} y1={94} x2={302} y2={138} />
          <Head cx={318} cy={92} r={6.5} />
          <path d="M294 74 L294 56 M290 61 L294 56 L298 61" fill="none" stroke="var(--ok)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={270} y={50} text="Dos arrondi haut · 180°" tone="ok" />
          <Joint cx={298} cy={94} tone="ok" r={4.5} />
          <Joint cx={302} cy={138} tone="skill" />
        </>
      ),
    };
  }

  if (id === 'warmup-thoracic-shoulder-opener') {
    return {
      title: "Butcher's Block — Ouverture thorax & épaules",
      alignmentCue: 'Coudes posés sur banc/box, mains neutres, côtes rentrées',
      cleanCue: 'Poitrine descend doucement sans cambrer les lombaires',
      svg: (
        <>
          <Floor y={146} />
          {/* Elevated bench/box */}
          <rect x={216} y={96} width={76} height={50} rx={5} fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth={2.2} />
          <Label x={254} y={125} text="Box / Banc" tone="muted" size={8.5} />
          {/* Kneeling athlete */}
          <Limb x1={74} y1={142} x2={122} y2={142} />
          <Limb x1={122} y1={142} x2={126} y2={98} />
          {/* Torso dropping slightly */}
          <Limb x1={126} y1={98} x2={198} y2={106} thick />
          {/* Upper arms + forearms on bench */}
          <Limb x1={198} y1={106} x2={236} y2={94} />
          <Limb x1={236} y1={94} x2={228} y2={62} />
          <Head cx={194} cy={120} r={7} />
          {/* Opening arrow down */}
          <path d="M168 62 L168 92 M163 86 L168 92 L173 86" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={168} y={54} text="Ouvrir la poitrine" tone="accent" />
          <Label x={106} y={84} text="Côtes rentrées" tone="skill" />
          <Label x={262} y={56} text="Coudes calés" tone="ok" />
          <Joint cx={126} cy={98} tone="skill" />
          <Joint cx={198} cy={106} tone="accent" r={4.5} />
          <Joint cx={236} cy={94} tone="ok" />
        </>
      ),
    };
  }

  if (id === 'warmup-elbow-bicep-glide') {
    return {
      title: 'Glissement tendineux coude / biceps',
      alignmentCue: 'Rotation douce paume haut ↔ paume bas, coude fluide',
      cleanCue: 'Extension contrôlée sans à-coup avant planche & tirage',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. FLEXION / PRONATION" />
          <Limb x1={52} y1={58} x2={72} y2={112} thick />
          <Limb x1={72} y1={112} x2={122} y2={76} />
          <path d="M108 62 A18 18 0 0 1 136 82" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" />
          <path d="M132 76 L136 83 L129 84" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={90} y={146} text="Rotation poignet / avant-bras" tone="skill" />
          <Joint cx={72} cy={112} tone="accent" r={4.8} />
          <Joint cx={122} cy={76} tone="skill" />

          <StepBadge x={270} text="2. EXTENSION 180°" accent />
          <Limb x1={216} y1={78} x2={270} y2={78} thick />
          <Limb x1={270} y1={78} x2={326} y2={78} />
          <line x1={216} y1={78} x2={326} y2={78} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="3 4" opacity={0.6} />
          <Label x={270} y={60} text="Ligne tendineuse 180°" tone="ok" />
          <Label x={270} y={114} text="Paume face avant / supination" tone="accent" />
          <Label x={270} y={146} text="Maintenir 5 s très doux" tone="muted" />
          <Joint cx={270} cy={78} tone="ok" r={4.8} />
          <Joint cx={326} cy={78} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'warmup-straddle-pancake') {
    return {
      title: 'Seated Pancake Stretch',
      alignmentCue: 'Jambes écartées tendues, rotules vers le plafond',
      cleanCue: 'Bascule du bassin par les hanches (dos droit, pas rond)',
      svg: (
        <>
          <Floor y={146} />
          {/* V legs spread */}
          <Limb x1={180} y1={134} x2={72} y2={106} />
          <Limb x1={180} y1={134} x2={288} y2={106} />
          {/* Straight torso leaning forward (side/3-4 hint) */}
          <Limb x1={180} y1={134} x2={180} y2={66} thick />
          {/* Hands reaching far forward */}
          <Limb x1={180} y1={76} x2={132} y2={46} />
          <Limb x1={180} y1={76} x2={228} y2={46} />
          <Head cx={180} cy={48} r={7.5} />
          <path d="M180 116 L180 132 M175 127 L180 132 L185 127" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={92} y={88} text="Genoux verrouillés" tone="skill" />
          <Label x={272} y={88} text="Rotules ↑" tone="skill" />
          <Label x={180} y={24} text="Bascule bassin · Dos long" tone="accent" />
          <Joint cx={180} cy={134} tone="accent" r={4.5} />
          <Joint cx={72} cy={106} tone="skill" />
          <Joint cx={288} cy={106} tone="skill" />
        </>
      ),
    };
  }

  // =========================================================================
  // PREHAB (4)
  // =========================================================================
  if (id === 'prehab-finger-glide-extensors') {
    return {
      title: 'Tendon Glides doigts & extenseurs',
      alignmentCue: 'Enchaînement fluide sans pincement sur les poulies',
      cleanCue: 'Droite → Crochet → Poing plat → Ouverture élastique',
      svg: (
        <>
          <StepBadge x={52} y={28} text="1. DROITE" />
          <rect x={38} y={86} width={28} height={36} rx={6} fill="var(--surface-elevated)" stroke="var(--ink)" strokeWidth={2.2} />
          <Limb x1={42} y1={86} x2={42} y2={46} />
          <Limb x1={52} y1={86} x2={52} y2={42} />
          <Limb x1={62} y1={86} x2={62} y2={48} />

          <StepBadge x={138} y={28} text="2. CROCHET" />
          <rect x={124} y={86} width={28} height={36} rx={6} fill="var(--surface-elevated)" stroke="var(--ink)" strokeWidth={2.2} />
          <path d="M128 86 L128 60 L144 66" fill="none" stroke="var(--ink)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M138 86 L138 56 L154 62" fill="none" stroke="var(--ink)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
          <Joint cx={128} cy={60} tone="warn" r={3} />

          <StepBadge x={224} y={28} text="3. POING" />
          <rect x={208} y={76} width={32} height={46} rx={10} fill="var(--surface-elevated)" stroke="var(--ink)" strokeWidth={2.5} />
          <line x1={212} y1={96} x2={236} y2={96} stroke="var(--muted)" strokeWidth={2} />

          <StepBadge x={310} y={28} text="4. EXTENSEURS" accent />
          <rect x={296} y={86} width={28} height={36} rx={6} fill="var(--surface-elevated)" stroke="var(--ink)" strokeWidth={2.2} />
          <Limb x1={296} y1={86} x2={282} y2={48} />
          <Limb x1={310} y1={86} x2={310} y2={42} />
          <Limb x1={324} y1={86} x2={338} y2={48} />
          <ellipse cx={310} cy={62} rx={26} ry={6} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
          <Label x={180} y={148} text="Vascularise les poulies · zéro charge lourde" tone="ok" size={9.5} />
        </>
      ),
    };
  }

  if (id === 'prehab-elbow-bicep-wall-iso') {
    return {
      title: 'Isométrie douce tendon distal biceps au mur',
      alignmentCue: 'Bras tendu, paume contre le mur, épaule basse',
      cleanCue: 'Poussée douce 30–50 % sans douleur aiguë au pli du coude',
      svg: (
        <>
          <Floor y={148} />
          <Wall x={264} y1={24} y2={148} />
          {/* Standing athlete */}
          <Head cx={154} cy={42} r={8} />
          <Limb x1={154} y1={52} x2={154} y2={106} thick />
          <Limb x1={154} y1={106} x2={140} y2={146} />
          <Limb x1={154} y1={106} x2={168} y2={146} />
          {/* Arm pressing palm flat on wall */}
          <Limb x1={154} y1={66} x2={208} y2={66} />
          <Limb x1={208} y1={66} x2={260} y2={66} />
          <path d="M220 50 L252 50 M246 46 L252 50 L246 54" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={226} y={40} text="Poussée 30–50 %" tone="accent" />
          <Label x={208} y={90} text="Tendon biceps protégé" tone="ok" />
          <Joint cx={154} cy={66} tone="skill" />
          <Joint cx={208} cy={66} tone="ok" r={4.5} />
          <Joint cx={260} cy={66} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'prehab-wrist-eccentric-curl') {
    return {
      title: 'Eccentric Wrist Curls (fléchisseurs / extenseurs)',
      alignmentCue: 'Avant-bras posé à plat sur banc, poignet libre au bord',
      cleanCue: 'Descente très lente de 3 à 4 s (bouteille ou haltère léger)',
      svg: (
        <>
          <Floor y={148} />
          {/* Bench */}
          <rect x={58} y={88} width={166} height={60} rx={6} fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth={2.2} />
          <Label x={140} y={122} text="Support / Banc" tone="muted" size={9} />
          {/* Forearm flat */}
          <Limb x1={82} y1={82} x2={222} y2={82} thick />
          {/* Hand ghost top + active bottom */}
          <line x1={224} y1={82} x2={260} y2={58} stroke="var(--muted)" strokeWidth={3.5} strokeDasharray="4 3" strokeLinecap="round" />
          <Limb x1={224} y1={82} x2={262} y2={108} />
          {/* Light bottle / dumbbell */}
          <circle cx={266} cy={112} r={9} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} />
          <path d="M286 58 L286 108 M281 102 L286 108 L291 102" fill="none" stroke="var(--warn)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={306} y={86} text="3–4 s" tone="warn" anchor="start" />
          <Label x={256} y={44} text="Descente lente" tone="accent" />
          <Joint cx={224} cy={82} tone="accent" r={4.5} />
        </>
      ),
    };
  }

  if (id === 'prehab-banded-facepull-er') {
    return {
      title: 'Banded Face Pull + External Rotation',
      alignmentCue: 'Tirage élastique vers le front, côtes fermées',
      cleanCue: 'Pouces pointent vers l’arrière · pause 1 s omoplates serrées',
      svg: (
        <>
          <Floor y={148} />
          {/* Anchor post left */}
          <line x1={38} y1={24} x2={38} y2={148} stroke="var(--border-strong)" strokeWidth={4} strokeLinecap="round" />
          {/* Standing athlete side view */}
          <Head cx={240} cy={44} r={8} />
          <Limb x1={240} y1={54} x2={240} y2={108} thick />
          <Limb x1={240} y1={108} x2={228} y2={146} />
          <Limb x1={240} y1={108} x2={252} y2={146} />
          {/* Bent arm pulling toward forehead */}
          <Limb x1={240} y1={68} x2={200} y2={68} />
          <Limb x1={200} y1={68} x2={212} y2={42} />
          {/* Band */}
          <line x1={40} y1={68} x2={210} y2={44} stroke="var(--accent)" strokeWidth={2.6} strokeDasharray="5 3" />
          {/* Pull + external rotation arrows */}
          <path d="M168 38 L194 38 M189 34 L194 38 L189 42" fill="none" stroke="var(--skill)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M226 30 A14 14 0 0 1 244 26" fill="none" stroke="var(--ok)" strokeWidth={2} strokeLinecap="round" />
          <Label x={118} y={40} text="Vers le front" tone="skill" />
          <Label x={282} y={32} text="Pouces ↻" tone="ok" />
          <Label x={156} y={108} text="Pause 1 s omoplates serrées" tone="accent" />
          <Joint cx={240} cy={68} tone="skill" />
          <Joint cx={200} cy={68} tone="accent" />
        </>
      ),
    };
  }

  // =========================================================================
  // HANDSTAND (7)
  // =========================================================================
  if (id === 'hs-back-to-wall' || id === 'hs-chest-to-wall-line') {
    const isChest = id === 'hs-chest-to-wall-line';
    return {
      title: isChest ? 'Chest-to-Wall Handstand' : 'Back-to-Wall Handstand',
      alignmentCue: isChest
        ? 'Ventre face au mur · mains à 1 longueur de main du mur'
        : 'Dos au mur · bassin rétroverti (éviter la banane)',
      cleanCue: 'Épaules ouvertes 180°, oreilles encadrées par les biceps',
      svg: (
        <>
          <Floor y={148} />
          <Wall x={isChest ? 236 : 124} y1={14} y2={148} />
          <line x1={180} y1={18} x2={180} y2={148} stroke="var(--accent)" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.6} />
          {/* Hands */}
          <Limb x1={168} y1={148} x2={192} y2={148} />
          {/* Vertical line */}
          <Limb x1={180} y1={146} x2={180} y2={104} />
          <Limb x1={180} y1={104} x2={180} y2={62} thick />
          <Limb x1={180} y1={62} x2={isChest ? 228 : 132} y2={20} />
          <Head cx={180} cy={126} r={7} />
          <Label x={isChest ? 104 : 254} y={58} text="Bassin neutre" tone="ok" />
          <Label x={isChest ? 104 : 254} y={96} text="Épaules ouvertes" tone="accent" />
          <Label x={isChest ? 286 : 74} y={28} text={isChest ? 'Orteils' : 'Talons'} tone="skill" />
          <Joint cx={180} cy={146} tone="accent" />
          <Joint cx={180} cy={104} tone="accent" />
          <Joint cx={180} cy={62} tone="ok" />
        </>
      ),
    };
  }

  if (id === 'hs-tuck-hold') {
    return {
      title: 'Tuck Handstand Hold',
      alignmentCue: 'Hanches empilées verticalement au-dessus des épaules',
      cleanCue: 'Genoux groupés près de la poitrine, épaules bien ouvertes',
      svg: (
        <>
          <Floor y={148} />
          <line x1={180} y1={24} x2={180} y2={148} stroke="var(--accent)" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.6} />
          <Limb x1={168} y1={148} x2={192} y2={148} />
          <Limb x1={180} y1={146} x2={180} y2={102} />
          <Limb x1={180} y1={102} x2={180} y2={60} thick />
          {/* Tucked knees toward chest */}
          <Limb x1={180} y1={60} x2={144} y2={76} />
          <Limb x1={144} y1={76} x2={162} y2={52} />
          <Head cx={180} cy={126} r={7} />
          <Label x={256} y={62} text="Hanches empilées" tone="ok" />
          <Label x={94} y={68} text="Genoux groupés" tone="skill" />
          <Label x={256} y={108} text="Épaules ouvertes" tone="accent" />
          <Joint cx={180} cy={146} tone="accent" />
          <Joint cx={180} cy={102} tone="accent" />
          <Joint cx={180} cy={60} tone="ok" />
        </>
      ),
    };
  }

  if (id === 'hs-floor-elevated-line') {
    return {
      title: 'Pike Handstand Hold (pieds surélevés)',
      alignmentCue: 'Pieds sur banc/box · hanches empilées sur épaules et mains',
      cleanCue: 'Coudes tendus 180°, dos plat vertical, poussée active',
      svg: (
        <>
          <Floor y={148} />
          <rect x={218} y={84} width={76} height={64} rx={6} fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth={2.2} />
          <Label x={256} y={120} text="Box / Banc" tone="muted" size={8.5} />
          <Limb x1={134} y1={146} x2={134} y2={106} />
          <Limb x1={134} y1={106} x2={134} y2={62} thick />
          <Limb x1={134} y1={62} x2={228} y2={82} />
          <Head cx={142} cy={126} r={6.5} />
          <line x1={134} y1={24} x2={134} y2={148} stroke="var(--accent)" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.65} />
          <Label x={78} y={64} text="Ligne verticale" tone="accent" />
          <Label x={256} y={68} text="Pieds posés" tone="skill" />
          <Joint cx={134} cy={146} tone="accent" />
          <Joint cx={134} cy={106} tone="accent" />
          <Joint cx={134} cy={62} tone="ok" />
        </>
      ),
    };
  }

  // =========================================================================
  // PULL / CHIN / ARCHER / OAP / HANG (10)
  // =========================================================================
  if (
    id === 'weighted-pullup' ||
    id === 'weighted-chinup' ||
    id === 'pause-top-pullup' ||
    id === 'explosive-pullup-bw' ||
    id === 'bw-pullup-volume'
  ) {
    const isWeighted = id === 'weighted-pullup' || id === 'weighted-chinup';
    const isPaused = id === 'pause-top-pullup';
    return {
      title: isPaused ? 'Traction strict pause haute 1 s' : 'Traction stricte (standard compétition)',
      alignmentCue: '1. Départ dead-hang bras verrouillés 180° · zéro élan',
      cleanCue: '2. Menton NETTEMENT AU-DESSUS du bord supérieur de la barre',
      svg: (
        <>
          <StepDivider />
          {/* Step 1: Full dead hang */}
          <StepBadge x={90} text="1. DEAD-HANG 180°" />
          <PullupBar x1={38} x2={142} y={32} />
          <Limb x1={90} y1={32} x2={90} y2={68} />
          <Limb x1={90} y1={68} x2={90} y2={108} thick />
          <Limb x1={90} y1={108} x2={90} y2={140} />
          <Head cx={90} cy={58} r={7} />
          {isWeighted ? <BeltWeight cx={90} y={114} /> : null}
          <Label x={46} y={64} text="180°" tone="skill" />
          <Label x={90} y={160} text="Immobile · bras tendus" tone="muted" />
          <Joint cx={90} cy={32} tone="skill" />
          <Joint cx={90} cy={68} tone="skill" />

          {/* Step 2: Chin CLEARLY ABOVE bar top line */}
          <StepBadge x={270} text="2. MENTON > BARRE" accent />
          <PullupBar x1={212} x2={328} y={58} />
          {/* Clear dashed top-of-bar reference line */}
          <line x1={206} y1={55} x2={334} y2={55} stroke="var(--ok)" strokeWidth={1.6} strokeDasharray="4 3" />
          {/* Head CLEARLY ABOVE the bar line */}
          <Head cx={270} cy={40} r={8.5} />
          {/* Chin marker dot */}
          <circle cx={270} cy={49} r={2.5} fill="var(--ok)" />
          {/* Arms bent pulling chest toward bar */}
          <Limb x1={248} y1={58} x2={242} y2={82} />
          <Limb x1={242} y1={82} x2={270} y2={68} />
          <Limb x1={292} y1={58} x2={298} y2={82} />
          <Limb x1={298} y1={82} x2={270} y2={68} />
          {/* Straight torso and legs */}
          <Limb x1={270} y1={60} x2={270} y2={106} thick />
          <Limb x1={270} y1={106} x2={270} y2={138} />
          {isWeighted ? <BeltWeight cx={270} y={114} /> : null}
          <Label x={326} y={44} text="Menton ✓" tone="ok" anchor="middle" size={8.5} />
          <Label x={270} y={160} text={isPaused ? 'Pause 1 s · zéro kip' : 'Mâchoire au-dessus de la barre'} tone="ok" />
          <Joint cx={248} cy={58} tone="accent" />
          <Joint cx={292} cy={58} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'archer-pullup') {
    return {
      title: 'Archer Pull-Up (vue de face)',
      alignmentCue: 'Bras moteur tire vers l’épaule · bras assistant quasi tendu',
      cleanCue: 'Menton franchement au-dessus côté moteur · symétrique G/D',
      svg: (
        <>
          <PullupBar x1={52} x2={308} y={44} />
          <line x1={52} y1={41} x2={308} y2={41} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.75} />
          {/* Shifted torso right side pulling toward right hand */}
          <Head cx={222} cy={28} r={8} />
          {/* Bent pulling right arm */}
          <Limb x1={250} y1={44} x2={264} y2={76} />
          <Limb x1={264} y1={76} x2={222} y2={58} />
          {/* Straight assisting left arm */}
          <Limb x1={106} y1={44} x2={222} y2={58} />
          {/* Torso + straight legs */}
          <Limb x1={222} y1={48} x2={222} y2={106} thick />
          <Limb x1={222} y1={106} x2={218} y2={148} />
          <Label x={136} y={76} text="Bras tendu assistant" tone="skill" />
          <Label x={286} y={28} text="Menton ✓" tone="ok" />
          <Label x={128} y={132} text="Alterner gauche / droite" tone="muted" />
          <Joint cx={106} cy={44} tone="skill" />
          <Joint cx={250} cy={44} tone="accent" r={4.5} />
          <Joint cx={264} cy={76} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'band-one-arm-pullup') {
    return {
      title: 'Band-Assisted One-Arm Pull-Up',
      alignmentCue: '1 bras moteur à la barre · élastique/main d’aide réglé bas',
      cleanCue: 'Menton au-dessus, descente lente 2–3 s sans vriller le buste',
      svg: (
        <>
          <PullupBar x1={96} x2={264} y={36} />
          {/* Band looping from bar down under hip/foot */}
          <path d="M148 36 L142 126 Q162 142 182 126 L186 68" fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeDasharray="5 3" />
          {/* Pulling athlete on one arm */}
          <Head cx={196} cy={22} r={8} />
          <Limb x1={206} y1={36} x2={228} y2={68} />
          <Limb x1={228} y1={68} x2={196} y2={54} />
          <Limb x1={196} y1={44} x2={196} y2={102} thick />
          <Limb x1={196} y1={102} x2={196} y2={146} />
          <Label x={112} y={84} text="Élastique d’aide" tone="accent" />
          <Label x={282} y={62} text="Bras moteur" tone="ok" />
          <Label x={252} y={24} text="Menton ✓" tone="ok" />
          <Joint cx={206} cy={36} tone="ok" r={4.8} />
          <Joint cx={228} cy={68} tone="accent" />
        </>
      ),
    };
  }

  if (id === 'active-dead-hang' || id === 'scapular-pullup-arch-hang') {
    const isScap = id === 'scapular-pullup-arch-hang';
    return {
      title: isScap ? 'Scapular Pull-Ups & Arch Hang' : 'Dead Hang & Active Hang',
      alignmentCue: 'Coudes strictement tendus 180°, prise pleine main',
      cleanCue: 'Abaisser les omoplates loin des oreilles (sans plier les coudes)',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. PASSIF" />
          <PullupBar x1={38} x2={142} y={28} />
          <Limb x1={90} y1={28} x2={90} y2={76} />
          <Limb x1={90} y1={76} x2={90} y2={116} thick />
          <Limb x1={90} y1={116} x2={90} y2={150} />
          <Head cx={90} cy={62} r={7} />
          <Label x={90} y={166} text="Épaules hautes · détente" tone="muted" />
          <Joint cx={90} cy={76} tone="warn" />

          <StepBadge x={270} text="2. ACTIF" accent />
          <PullupBar x1={218} x2={322} y={28} />
          <Limb x1={270} y1={28} x2={270} y2={62} />
          <Limb x1={270} y1={62} x2={270} y2={106} thick />
          <Limb x1={270} y1={106} x2={270} y2={144} />
          <Head cx={270} cy={46} r={7} />
          <path d="M296 54 L296 76 M291 71 L296 76 L301 71" fill="none" stroke="var(--ok)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={312} y={68} text="Déprimer" tone="ok" anchor="start" />
          <Label x={270} y={166} text="Coudes 180° · omoplates basses" tone="ok" />
          <Joint cx={270} cy={62} tone="ok" r={4.5} />
        </>
      ),
    };
  }

  if (id === 'towel-door-iso-row') {
    return {
      title: 'Isometric Towel / Door Row',
      alignmentCue: 'Serviette nouée porte fermée côté charnière (testée)',
      cleanCue: 'Omoplates serrées en arrière · tension isométrique 75–85 %',
      svg: (
        <>
          <Floor y={148} />
          <Wall x={78} y1={16} y2={148} />
          {/* Towel anchor */}
          <line x1={78} y1={72} x2={152} y2={78} stroke="var(--accent)" strokeWidth={4} strokeLinecap="round" />
          {/* Leaning back athlete */}
          <Limb x1={152} y1={78} x2={182} y2={88} />
          <Limb x1={182} y1={88} x2={132} y2={144} thick />
          <Limb x1={132} y1={144} x2={96} y2={144} />
          <Head cx={196} cy={72} r={7.5} />
          <path d="M168 58 L194 58 M189 54 L194 58 L189 62" fill="none" stroke="var(--ok)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={198} y={48} text="Tirer omoplates" tone="ok" />
          <Label x={244} y={118} text="Dos gainé · sans matériel" tone="skill" />
          <Joint cx={152} cy={78} tone="accent" />
          <Joint cx={182} cy={88} tone="ok" />
        </>
      ),
    };
  }

  // =========================================================================
  // DIPS (4)
  // =========================================================================
  if (id === 'weighted-dip' || id === 'pause-bottom-dip' || id === 'ring-dip-strict' || id === 'straight-bar-dip') {
    const isWeighted = id === 'weighted-dip' || id === 'pause-bottom-dip';
    return {
      title: 'Dip strict (standard amplitude)',
      alignmentCue: '1. Lockout complet 180° en haut, épaules basses',
      cleanCue: '2. Épaule ≤ niveau du coude en bas · zéro rebond/kip',
      svg: (
        <>
          <StepDivider />
          {/* Step 1: Lockout top */}
          <StepBadge x={90} text="1. LOCKOUT HAUT" />
          <line x1={38} y1={96} x2={142} y2={96} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          <Head cx={90} cy={36} r={7} />
          <Limb x1={90} y1={48} x2={90} y2={94} />
          <Limb x1={90} y1={50} x2={90} y2={106} thick />
          <Limb x1={90} y1={106} x2={90} y2={140} />
          {isWeighted ? <BeltWeight cx={90} y={112} /> : null}
          <Label x={122} y={64} text="180°" tone="skill" />
          <Joint cx={90} cy={50} tone="skill" />
          <Joint cx={90} cy={96} tone="accent" />

          {/* Step 2: Bottom strict depth shoulder <= elbow */}
          <StepBadge x={270} text="2. ÉPAULE ≤ COUDE" accent />
          <line x1={214} y1={92} x2={326} y2={92} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          <line x1={206} y1={72} x2={334} y2={72} stroke="var(--ok)" strokeWidth={1.6} strokeDasharray="4 3" />
          {/* Slightly leaned torso */}
          <Head cx={280} cy={52} r={7.5} />
          <Limb x1={270} y1={92} x2={240} y2={72} />
          <Limb x1={240} y1={72} x2={274} y2={78} />
          <Limb x1={274} y1={78} x2={266} y2={114} thick />
          <Limb x1={266} y1={114} x2={268} y2={142} />
          {isWeighted ? <BeltWeight cx={266} y={118} /> : null}
          <Label x={228} y={64} text="Coude" tone="muted" size={8} />
          <Label x={306} y={66} text="≤ 90° ✓" tone="ok" size={8.5} />
          <Label x={270} y={160} text={id === 'pause-bottom-dip' ? 'Pause 1 s en bas' : 'Profondeur validée'} tone="ok" />
          <Joint cx={240} cy={72} tone="skill" r={4} />
          <Joint cx={274} cy={78} tone="ok" r={4.8} />
        </>
      ),
    };
  }

  // ── 9 Abs & Core Complements ──
  if (id === 'abs-lsit-floor') {
    return {
      title: 'L-Sit (sol / parallettes)',
      alignmentCue: '1. Dépression scapulaire, coudes verrouillés 180°',
      cleanCue: '2. Jambes tendues à l’horizontale, bassin décollé',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. TUCK PRÉPA" />
          <Floor x1={16} x2={164} y={142} />
          <Parallettes x={74} y={142} width={36} height={14} />
          <Limb x1={90} y1={128} x2={90} y2={82} />
          <Limb x1={90} y1={82} x2={86} y2={114} thick />
          <Head cx={92} cy={66} r={7} />
          <Limb x1={86} y1={114} x2={114} y2={106} />
          <Limb x1={114} y1={106} x2={108} y2={122} />
          <Joint cx={90} cy={82} tone="skill" />
          <Joint cx={90} cy={128} tone="accent" r={3.5} />
          <Label x={90} y={160} text="Pousse le sol" tone="muted" />

          <StepBadge x={270} text="2. L-SIT 90°" accent />
          <Floor x1={196} x2={344} y={142} />
          <Parallettes x={238} y={142} width={36} height={14} />
          <Limb x1={254} y1={128} x2={254} y2={82} />
          <Limb x1={254} y1={82} x2={248} y2={114} thick />
          <Head cx={256} cy={66} r={7} />
          <Limb x1={248} y1={114} x2={318} y2={114} thick />
          <line x1={248} y1={114} x2={326} y2={114} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="3 3" />
          <Label x={300} y={102} text="90° tendu ✓" tone="ok" size={8.5} />
          <Label x={232} y={96} text="180°" tone="skill" size={8} />
          <Joint cx={254} cy={82} tone="skill" />
          <Joint cx={248} cy={114} tone="ok" r={4.5} />
          <Label x={270} y={160} text="Bassin décollé" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-bar-lsit') {
    return {
      title: 'L-Sit sur barre (haute / parallèles)',
      alignmentCue: '1. Suspension stable, épaules actives sans balancer',
      cleanCue: '2. Jambes tendues à 90° ou plus haut, zéro kip',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. DEAD HANG ACTIF" />
          <PullupBar x1={40} x2={140} y={26} />
          <Limb x1={90} y1={26} x2={90} y2={58} />
          <Limb x1={90} y1={58} x2={90} y2={98} thick />
          <Limb x1={90} y1={98} x2={90} y2={144} />
          <Head cx={90} cy={46} r={7} />
          <Joint cx={90} cy={58} tone="skill" />
          <Label x={90} y={160} text="Corps calme" tone="muted" />

          <StepBadge x={270} text="2. COMPRESSION 90°" accent />
          <PullupBar x1={210} x2={310} y={26} />
          <Limb x1={250} y1={26} x2={250} y2={58} />
          <Limb x1={250} y1={58} x2={248} y2={98} thick />
          <Head cx={252} cy={46} r={7} />
          <Limb x1={248} y1={98} x2={318} y2={98} thick />
          <line x1={248} y1={98} x2={324} y2={98} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="3 3" />
          <Label x={294} y={84} text="90° strict ✓" tone="ok" size={8.5} />
          <Joint cx={250} cy={58} tone="skill" />
          <Joint cx={248} cy={98} tone="ok" r={4.5} />
          <Label x={270} y={160} text="Genoux tendus" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-dragon-flag') {
    return {
      title: 'Dragon Flag (strict / négatives)',
      alignmentCue: '1. Appui sur omoplates uniquement (jamais la nuque)',
      cleanCue: '2. Ligne épaules–hanches–pieds rigide en descente lente',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. HAUT CHANDELLE" />
          <Floor x1={16} x2={164} y={142} />
          <circle cx={42} cy={136} r={5} fill="var(--muted)" />
          <Limb x1={42} y1={136} x2={72} y2={134} />
          <Limb x1={72} y1={134} x2={98} y2={54} thick />
          <Limb x1={98} y1={54} x2={106} y2={28} />
          <Head cx={60} cy={136} r={6.5} />
          <Joint cx={72} cy={134} tone="skill" />
          <Label x={118} y={92} text="Fessiers serrés" tone="muted" size={8} />

          <StepBadge x={270} text="2. DESCENTE RIGIDE" accent />
          <Floor x1={196} x2={344} y={142} />
          <circle cx={218} cy={136} r={5} fill="var(--muted)" />
          <Limb x1={218} y1={136} x2={244} y2={134} />
          <Limb x1={244} y1={134} x2={326} y2={98} thick />
          <line x1={244} y1={134} x2={334} y2={94} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="3 3" />
          <Head cx={232} cy={136} r={6.5} />
          <path d="M312 68 L312 92 M307 86 L312 92 L317 86" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={294} y={62} text="2–4 s lent ✓" tone="ok" size={8.5} />
          <Joint cx={244} cy={134} tone="skill" />
          <Joint cx={286} cy={116} tone="ok" r={4.5} />
          <Label x={270} y={160} text="Zéro cassure hanche" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-leg-raises') {
    return {
      title: 'Montées de jambes strictes',
      alignmentCue: '1. Lombaires plaquées au sol sans cambrer en bas',
      cleanCue: '2. Jambes tendues montées à 90° sans élan',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. BAS CONTRÔLÉ" />
          <Floor x1={16} x2={164} y={140} />
          <Head cx={36} cy={130} r={7} />
          <Limb x1={44} y1={132} x2={92} y2={134} thick />
          <Limb x1={92} y1={134} x2={148} y2={122} thick />
          <Joint cx={92} cy={134} tone="accent" r={4} />
          <Label x={90} y={114} text="Dos plaqué au sol" tone="muted" size={8} />

          <StepBadge x={270} text="2. MONTÉE 90°" accent />
          <Floor x1={196} x2={344} y={140} />
          <Head cx={218} cy={130} r={7} />
          <Limb x1={226} y1={132} x2={276} y2={134} thick />
          <Limb x1={276} y1={134} x2={276} y2={58} thick />
          <path d="M312 110 A38 38 0 0 0 286 68" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" />
          <Label x={312} y={76} text="90° ✓" tone="ok" size={8.5} />
          <Joint cx={276} cy={134} tone="ok" r={4.5} />
          <Label x={270} y={160} text="Descente freinée" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-side-plank-left' || id === 'abs-side-plank-right') {
    const isLeft = id === 'abs-side-plank-left';
    return {
      title: isLeft ? 'Planche latérale — Côté gauche (abdos)' : 'Planche latérale — Côté droit (abdos)',
      alignmentCue: '1. Coude pile sous l’épaule · buste face à l’horizon',
      cleanCue: '2. Hanche haute en ligne droite (≠ planche calisthenics)',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text={isLeft ? '1. APPUI GAUCHE' : '1. APPUI DROIT'} />
          <Floor x1={16} x2={164} y={140} />
          <Limb x1={48} y1={136} x2={68} y2={136} />
          <Limb x1={50} y1={136} x2={52} y2={98} />
          <Head cx={44} cy={88} r={7} />
          <Limb x1={52} y1={98} x2={138} y2={134} thick />
          <Joint cx={52} cy={98} tone="skill" />
          <Label x={96} y={160} text="Coude sous épaule" tone="muted" />

          <StepBadge x={270} text="2. LIGNE OBLIQUES" accent />
          <Floor x1={196} x2={344} y={140} />
          <Limb x1={226} y1={136} x2={248} y2={136} />
          <Limb x1={228} y1={136} x2={230} y2={88} />
          <Head cx={220} cy={78} r={7} />
          <Limb x1={230} y1={88} x2={326} y2={134} thick />
          <line x1={230} y1={88} x2={326} y2={134} stroke="var(--ok)" strokeWidth={1.4} strokeDasharray="3 3" />
          <path d="M276 128 L276 104 M271 110 L276 104 L281 110" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={282} y={76} text={isLeft ? 'Oblique G ✓' : 'Oblique D ✓'} tone="ok" size={8.5} />
          <Joint cx={276} cy={110} tone="ok" r={4.5} />
          <Label x={270} y={160} text="Bassin haut & gainé" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-front-plank') {
    return {
      title: 'Planche de face (gainage abdos)',
      alignmentCue: '1. Avant-bras au sol, épaules au-dessus des coudes',
      cleanCue: '2. Rétroversion active (fessiers serrés, zéro cambrure)',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. NE PAS CAMBRER" />
          <Floor x1={16} x2={164} y={140} />
          <Limb x1={44} y1={136} x2={64} y2={136} />
          <Limb x1={46} y1={136} x2={48} y2={102} />
          <Head cx={36} cy={96} r={6.5} />
          <path d="M48 102 Q96 126 142 132" fill="none" stroke="var(--danger)" strokeWidth={5} strokeLinecap="round" />
          <Label x={94} y={88} text="Cambrure ✗" tone="danger" size={8.5} />
          <Label x={90} y={160} text="Gainage abdos (≠ planche)" tone="muted" size={8} />

          <StepBadge x={270} text="2. HOLLOW ACTIF" accent />
          <Floor x1={196} x2={344} y={140} />
          <Limb x1={224} y1={136} x2={244} y2={136} />
          <Limb x1={226} y1={136} x2={228} y2={98} />
          <Head cx={216} cy={94} r={6.5} />
          <path d="M228 98 Q276 92 326 132" fill="none" stroke="var(--ok)" strokeWidth={5.5} strokeLinecap="round" />
          <Joint cx={228} cy={98} tone="skill" />
          <Joint cx={278} cy={104} tone="ok" r={4.5} />
          <Label x={282} y={76} text="Bassin rentré ✓" tone="ok" size={8.5} />
          <Label x={270} y={160} text="Fessiers & abdos serrés" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-russian-twists') {
    return {
      title: 'Russian Twists contrôlés',
      alignmentCue: '1. Buste droit incliné à 45° · genoux stables',
      cleanCue: '2. Rotation des épaules complète (pas seulement les bras)',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. POSITION V 45°" />
          <Floor x1={16} x2={164} y={142} />
          <Limb x1={60} y1={84} x2={88} y2={134} thick />
          <Head cx={54} cy={70} r={7} />
          <Limb x1={88} y1={134} x2={118} y2={106} thick />
          <Limb x1={118} y1={106} x2={138} y2={122} />
          <Joint cx={88} cy={134} tone="skill" />
          <Label x={90} y={160} text="Dos long & stable" tone="muted" />

          <StepBadge x={270} text="2. ROTATION BUSTE" accent />
          <Floor x1={196} x2={344} y={142} />
          <Limb x1={242} y1={84} x2={270} y2={134} thick />
          <Head cx={236} cy={70} r={7} />
          <Limb x1={270} y1={134} x2={300} y2={106} thick />
          <Limb x1={300} y1={106} x2={320} y2={122} />
          <path d="M222 100 Q256 122 292 98" fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeLinecap="round" />
          <path d="M286 94 L293 98 L287 104" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Joint cx={256} cy={108} tone="ok" r={4.5} />
          <Label x={272} y={56} text="Gauche ↔ Droite ✓" tone="ok" size={8.5} />
          <Label x={270} y={160} text="Sans à-coups" tone="ok" />
        </>
      ),
    };
  }

  if (id === 'abs-boat-hold') {
    return {
      title: 'Bateau — Boat Hold (Navasana)',
      alignmentCue: '1. Équilibre sur les ischions, poitrine ouverte',
      cleanCue: '2. Dos droit en V net, bras parallèles au sol',
      svg: (
        <>
          <StepDivider />
          <StepBadge x={90} text="1. VERSION TUCK" />
          <Floor x1={16} x2={164} y={142} />
          <Limb x1={62} y1={86} x2={90} y2={132} thick />
          <Head cx={56} cy={72} r={7} />
          <Limb x1={90} y1={132} x2={114} y2={104} thick />
          <Limb x1={114} y1={104} x2={136} y2={104} />
          <Limb x1={70} y1={98} x2={106} y2={98} />
          <Joint cx={90} cy={132} tone="skill" />
          <Label x={90} y={160} text="Poitrine haute" tone="muted" />

          <StepBadge x={270} text="2. BOAT EN V" accent />
          <Floor x1={196} x2={344} y={142} />
          <Limb x1={232} y1={78} x2={268} y2={134} thick />
          <Head cx={226} cy={64} r={7} />
          <Limb x1={268} y1={134} x2={326} y2={76} thick />
          <Limb x1={244} y1={96} x2={292} y2={96} />
          <line x1={240} y1={96} x2={302} y2={96} stroke="var(--ok)" strokeWidth={1.3} strokeDasharray="3 3" />
          <Joint cx={268} cy={134} tone="ok" r={4.5} />
          <Label x={278} y={56} text="V strict & immobile ✓" tone="ok" size={8.5} />
          <Label x={270} y={160} text="Épaules abaissées" tone="ok" />
        </>
      ),
    };
  }

  return null;
}

function buildPatternDiagram(exercise: Exercise): DiagramMeta {
  const id = exercise.id;
  const pattern = exercise.movementPattern;

  if (pattern === 'balance_hs') {
    return {
      title: 'Alignement Handstand libre',
      alignmentCue: 'Poignets · Épaules · Hanches · Chevilles alignés',
      cleanCue: 'Épaules ouvertes, bassin neutre, contrôle par les doigts',
      svg: (
        <>
          <Floor y={148} />
          <line x1={180} y1={16} x2={180} y2={148} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 4" opacity={0.65} />
          <Limb x1={166} y1={148} x2={194} y2={148} />
          <Limb x1={180} y1={146} x2={180} y2={104} />
          <Limb x1={180} y1={104} x2={180} y2={62} thick />
          <Limb x1={180} y1={62} x2={180} y2={20} />
          <Head cx={180} cy={126} r={7.5} />
          <path d="M214 106 L214 78 M208 84 L214 78 L220 84" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={256} y={96} text="Poussée ↑" tone="accent" />
          <Label x={112} y={78} text="Bassin neutre" tone="ok" />
          <Joint cx={180} cy={146} tone="accent" />
          <Joint cx={180} cy={104} tone="accent" />
          <Joint cx={180} cy={62} tone="ok" />
          <Joint cx={180} cy={20} tone="skill" />
        </>
      ),
    };
  }

  if (pattern === 'horizontal_push_iso') {
    const isAdv = id.includes('adv') || id.includes('super') || id.includes('straddle');
    const isLean = id.includes('lean');
    const isBand = id.includes('band');
    return {
      title: 'Planche isométrique bras tendus',
      alignmentCue: isLean ? 'Orteils au mur · épaules avancées devant les poignets' : 'Bras verrouillés 180° · protraction scapulaire haute',
      cleanCue: isAdv ? 'Dos plat horizontal, genoux reculés sous les hanches' : 'Hanches à hauteur d’épaules, zéro flexion coude',
      svg: (
        <>
          <Floor y={142} />
          {isLean ? <Wall x={302} y1={28} y2={142} /> : <Parallettes x={118} y={142} width={44} height={16} />}
          {isBand ? (
            <path d="M212 80 L212 22" fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeDasharray="5 3" />
          ) : null}
          {/* Arms leaned forward */}
          <Limb x1={140} y1={126} x2={112} y2={80} />
          {/* Horizontal torso */}
          <Limb x1={112} y1={80} x2={216} y2={80} thick />
          {isLean ? (
            <Limb x1={216} y1={80} x2={300} y2={92} />
          ) : isAdv ? (
            <>
              <Limb x1={216} y1={80} x2={236} y2={108} />
              <Limb x1={236} y1={108} x2={266} y2={108} />
            </>
          ) : (
            <>
              <Limb x1={216} y1={80} x2={198} y2={112} />
              <Limb x1={198} y1={112} x2={224} y2={112} />
            </>
          )}
          <Head cx={92} cy={76} r={7.5} />
          <line x1={140} y1={42} x2={140} y2={126} stroke="var(--skill)" strokeWidth={1.4} strokeDasharray="3 3" opacity={0.75} />
          <path d="M140 52 L112 52 M118 47 L112 52 L118 57" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={92} y={40} text="Lean avant" tone="accent" />
          <Label x={200} y={62} text="Protraction · 180°" tone="ok" />
          <Joint cx={140} cy={126} tone="accent" />
          <Joint cx={112} cy={80} tone="ok" r={4.5} />
          <Joint cx={216} cy={80} tone="skill" />
        </>
      ),
    };
  }

  if (pattern === 'horizontal_push_dyn') {
    return {
      title: 'Poussée horizontale / PPPU',
      alignmentCue: 'Repère anatomique : mains alignées vers les hanches',
      cleanCue: 'Descente contrôlée + protraction haute complète',
      svg: (
        <>
          <Floor y={142} />
          <StepDivider />
          <StepBadge x={90} text="1. HAUT (PROTRACT)" />
          <Limb x1={116} y1={140} x2={132} y2={88} />
          <Limb x1={132} y1={88} x2={34} y2={136} thick />
          <Head cx={146} cy={76} r={7} />
          <Joint cx={132} cy={88} tone="ok" r={4.2} />

          <StepBadge x={270} text="2. BAS (LEAN)" accent />
          <Limb x1={296} y1={140} x2={316} y2={116} />
          <Limb x1={316} y1={116} x2={212} y2={138} thick />
          <Head cx={332} cy={106} r={7} />
          <path d="M250 76 L286 76 M281 72 L286 76 L281 80" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={262} y={66} text="Mains → hanches" tone="accent" />
          <Joint cx={316} cy={116} tone="accent" r={4.2} />
        </>
      ),
    };
  }

  if (pattern === 'vertical_push') {
    const usesWall = id.includes('wall');
    const isElevated = id.includes('elevated');
    return {
      title: 'Poussée verticale (Pike / HSPU)',
      alignmentCue: 'Trajectoire en triangle (tête devant la ligne des mains)',
      cleanCue: 'Coudes serrés ~45°, extension complète 180° en haut',
      svg: (
        <>
          <Floor y={148} />
          {usesWall ? <Wall x={246} y1={16} y2={148} /> : null}
          {isElevated ? (
            <rect x={238} y={96} width={72} height={52} rx={6} fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth={2.2} />
          ) : null}
          <Limb x1={154} y1={146} x2={138} y2={110} />
          <Limb x1={138} y1={110} x2={174} y2={92} />
          <Limb x1={174} y1={92} x2={188} y2={48} thick />
          <Limb x1={188} y1={48} x2={isElevated ? 248 : usesWall ? 240 : 210} y2={isElevated ? 94 : 20} />
          <Head cx={142} cy={126} r={7} />
          <circle cx={114} cy={142} r={3.4} fill="var(--accent)" />
          <line x1={154} y1={146} x2={114} y2={142} stroke="var(--accent)" strokeWidth={1.3} strokeDasharray="3 3" />
          <path d="M90 120 L90 76 M84 82 L90 76 L96 82" fill="none" stroke="var(--ok)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={58} y={102} text="Poussée" tone="ok" />
          <Label x={68} y={136} text="Tête avant" tone="accent" />
          <Joint cx={154} cy={146} tone="accent" />
          <Joint cx={174} cy={92} tone="ok" r={4.2} />
        </>
      ),
    };
  }

  if (pattern === 'explosive_pull') {
    const isBand = id.includes('band');
    const isWeighted = id.includes('weighted');
    return {
      title: 'Muscle-Up / High Pull explosif',
      alignmentCue: 'Trajectoire en J autour de la barre · zéro chicken wing',
      cleanCue: 'Transition symétrique des 2 coudes · verrouillage haut',
      svg: (
        <>
          <PullupBar x1={96} x2={264} y={66} />
          {isBand ? (
            <line x1={144} y1={66} x2={144} y2={140} stroke="var(--accent)" strokeWidth={2.4} strokeDasharray="4 3" />
          ) : null}
          {/* Athlete transitioning/locked over bar */}
          <Head cx={180} cy={38} r={8} />
          <Limb x1={180} y1={66} x2={156} y2={92} />
          <Limb x1={156} y1={92} x2={180} y2={106} />
          <Limb x1={180} y1={52} x2={180} y2={116} thick />
          <Limb x1={180} y1={116} x2={180} y2={148} />
          {isWeighted ? <BeltWeight cx={180} y={120} /> : null}
          <path d="M220 134 Q252 84 212 46" fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeDasharray="4 3" />
          <path d="M218 44 L210 46 L214 53" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={274} y={96} text="Arc en J" tone="accent" />
          <Label x={96} y={42} text="Symétrique" tone="ok" />
          <Joint cx={180} cy={66} tone="accent" r={4.5} />
          <Joint cx={180} cy={106} tone="skill" />
        </>
      ),
    };
  }

  if (pattern === 'weighted_dip_push') {
    return {
      title: 'Push-Ups / Dips de renforcement',
      alignmentCue: 'Gainage droit, épaules basses, amplitude complète',
      cleanCue: 'Descente contrôlée, verrouillage complet des coudes en haut',
      svg: (
        <>
          <Floor y={142} />
          <StepDivider />
          <StepBadge x={90} text="1. HAUT" />
          <Limb x1={32} y1={138} x2={122} y2={92} thick />
          <Limb x1={122} y1={92} x2={122} y2={138} />
          <Head cx={136} cy={84} r={6.5} />
          <Joint cx={122} cy={92} tone="ok" />

          <StepBadge x={270} text="2. BAS" accent />
          <Limb x1={212} y1={138} x2={302} y2={122} thick />
          <Limb x1={302} y1={122} x2={302} y2={138} />
          <Head cx={318} cy={112} r={6.5} />
          <Label x={270} y={84} text="Poitrine bas · coudes serrés" tone="accent" />
          <Joint cx={302} cy={122} tone="accent" />
        </>
      ),
    };
  }

  if (pattern === 'front_lever_pull') {
    return {
      title: 'Front Lever contrôlé (Bonus #6)',
      alignmentCue: 'Bonus #6 uniquement · 3–4 séries propres, jamais à l’échec',
      cleanCue: 'Bras verrouillés 180°, dos plat horizontal, hanches hautes',
      svg: (
        <>
          <PullupBar x1={88} x2={272} y={30} />
          <line x1={88} y1={98} x2={278} y2={98} stroke="var(--ok)" strokeWidth={1.4} strokeDasharray="4 4" opacity={0.7} />
          <Limb x1={142} y1={30} x2={128} y2={98} />
          <Limb x1={128} y1={98} x2={224} y2={98} thick />
          <Limb x1={224} y1={98} x2={240} y2={70} />
          <Limb x1={240} y1={70} x2={270} y2={72} />
          <Head cx={110} cy={94} r={7.5} />
          <Label x={184} y={84} text="Dos horizontal & gainé" tone="ok" />
          <Label x={100} y={62} text="180°" tone="skill" />
          <Joint cx={142} cy={30} tone="accent" />
          <Joint cx={128} cy={98} tone="ok" r={4.5} />
          <Joint cx={224} cy={98} tone="skill" />
        </>
      ),
    };
  }

  if (pattern === 'core_compression') {
    return {
      title: 'Gainage & compression active',
      alignmentCue: 'Bas du dos plaqué · rétroversion active du bassin',
      cleanCue: 'Jambes tendues, expiration longue sans cambrer',
      svg: (
        <>
          <Floor y={138} />
          <path d="M88 94 Q180 144 276 84" fill="none" stroke="var(--ink)" strokeWidth={6} strokeLinecap="round" />
          <Head cx={74} cy={88} r={7.5} />
          <path d="M180 104 L180 132 M174 126 L180 132 L186 126" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <Label x={180} y={62} text="Compression active · lombaires plaquées" tone="ok" />
          <Joint cx={180} cy={121} tone="accent" r={4.5} />
          <Joint cx={128} cy={110} tone="skill" />
          <Joint cx={234} cy={106} tone="skill" />
        </>
      ),
    };
  }

  return {
    title: pattern === 'warmup' ? 'Échauffement articulaire' : 'Préhab tendineuse',
    alignmentCue: 'Amplitude douce, progressive et indolore',
    cleanCue: 'Contrôle lent et respiration fluide',
    svg: (
      <>
        <circle cx={180} cy={82} r={46} fill="none" stroke="var(--border-strong)" strokeWidth={2} strokeDasharray="5 5" />
        <path d="M140 82 A40 40 0 0 1 212 56" fill="none" stroke="var(--accent)" strokeWidth={3.2} strokeLinecap="round" />
        <path d="M220 82 A40 40 0 0 1 148 108" fill="none" stroke="var(--skill)" strokeWidth={3.2} strokeLinecap="round" />
        <circle cx={180} cy={82} r={12} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} />
        <Label x={180} y={150} text="Mobilité & protection tendineuse" tone="muted" size={9.5} />
      </>
    ),
  };
}

export function ExerciseDiagram({ exercise }: ExerciseDiagramProps) {
  const meta = buildSpecificDiagram(exercise.id) ?? buildPatternDiagram(exercise);

  return (
    <div
      id={`exercise-diagram-${exercise.id}`}
      className="overflow-hidden rounded-2xl border"
      style={{
        backgroundColor: 'var(--surface-muted)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-center justify-center px-2 py-2.5">
        <svg
          viewBox="0 0 360 176"
          className="h-[168px] w-full max-w-[360px]"
          role="img"
          aria-label={`Schéma biomécanique : ${meta.title} (${exercise.shortName})`}
        >
          {meta.svg}
        </svg>
      </div>
      <div
        className="grid grid-cols-1 gap-1 border-t px-3 py-2.5 text-[11px] sm:grid-cols-2"
        style={{
          backgroundColor: 'var(--surface-elevated)',
          borderColor: 'var(--border)',
        }}
      >
        <div>
          <span className="font-extrabold uppercase tracking-wider" style={{ color: 'var(--skill)' }}>
            Alignement :{' '}
          </span>
          <span style={{ color: 'var(--ink-secondary)' }}>{meta.alignmentCue}</span>
        </div>
        <div>
          <span className="font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Repère Clean :{' '}
          </span>
          <span style={{ color: 'var(--ink-secondary)' }}>{meta.cleanCue}</span>
        </div>
      </div>
    </div>
  );
}
