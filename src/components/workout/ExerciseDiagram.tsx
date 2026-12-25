import type { Exercise } from '../../domain/schemas.js';

interface ExerciseDiagramProps {
  exercise: Exercise;
}

interface DiagramMeta {
  alignmentCue: string;
  cleanCue: string;
  svg: React.ReactNode;
}

function JointDot({ cx, cy, accent = false }: { cx: number; cy: number; accent?: boolean }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={accent ? 4.5 : 3.5}
      fill={accent ? 'var(--accent)' : 'var(--skill)'}
      stroke="var(--surface)"
      strokeWidth={1.5}
    />
  );
}

function buildDiagram(exercise: Exercise): DiagramMeta {
  const id = exercise.id;
  const pattern = exercise.movementPattern;

  if (pattern === 'balance_hs') {
    return {
      alignmentCue: 'Poignets · Épaules · Hanches · Chevilles alignés',
      cleanCue: 'Épaules ouvertes, bassin neutre (zéro banane)',
      svg: (
        <>
          <line x1={55} y1={132} x2={265} y2={132} stroke="var(--border-strong)" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={160} y1={16} x2={160} y2={132} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 4" opacity={0.65} />
          {/* Hands / wrists */}
          <line x1={148} y1={132} x2={172} y2={132} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          {/* Arms + torso + legs */}
          <line x1={160} y1={130} x2={160} y2={92} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={160} y1={92} x2={160} y2={58} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <line x1={160} y1={58} x2={160} y2={22} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          {/* Head */}
          <circle cx={160} cy={112} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
          {/* Push arrow */}
          <path d="M188 94 L188 76 M183 81 L188 76 L193 81" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={198} y={89} fill="var(--accent)" fontSize={9} fontWeight={700}>Poussée</text>
          <JointDot cx={160} cy={130} accent />
          <JointDot cx={160} cy={92} accent />
          <JointDot cx={160} cy={58} />
          <JointDot cx={160} cy={22} />
        </>
      ),
    };
  }

  if (pattern === 'horizontal_push_iso') {
    const isAdv = id.includes('adv') || id.includes('super') || id.includes('straddle');
    const isLean = id.includes('lean');
    return {
      alignmentCue: isLean ? 'Orteils au mur · épaules en avant des poignets' : 'Bras verrouillés · protraction scapulaire haute',
      cleanCue: isAdv ? 'Genoux reculés sous les hanches, dos arrondi haut' : 'Coudes tendus 100 %, bassin à hauteur d’épaules',
      svg: (
        <>
          <line x1={30} y1={124} x2={290} y2={124} stroke="var(--border-strong)" strokeWidth={2.5} strokeLinecap="round" />
          {isLean ? (
            <line x1={262} y1={24} x2={262} y2={124} stroke="var(--border-strong)" strokeWidth={3} strokeLinecap="round" />
          ) : (
            <>
              <path d="M108 124 L108 110 L144 110 L144 124" fill="none" stroke="var(--muted)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {/* Arms leaning forward */}
          <line x1={126} y1={110} x2={100} y2={68} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          {/* Torso horizontal */}
          <line x1={100} y1={68} x2={194} y2={68} stroke="var(--ink)" strokeWidth={5.5} strokeLinecap="round" />
          {/* Legs */}
          {isLean ? (
            <line x1={194} y1={68} x2={262} y2={76} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          ) : isAdv ? (
            <>
              <line x1={194} y1={68} x2={212} y2={92} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
              <line x1={212} y1={92} x2={236} y2={92} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
            </>
          ) : (
            <>
              <line x1={194} y1={68} x2={176} y2={96} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
              <line x1={176} y1={96} x2={200} y2={96} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
            </>
          )}
          <circle cx={82} cy={66} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
          {/* Forward lean guide */}
          <line x1={126} y1={42} x2={126} y2={110} stroke="var(--skill)" strokeWidth={1.5} strokeDasharray="3 3" opacity={0.7} />
          <path d="M126 48 L102 48 M107 43 L102 48 L107 53" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={58} y={40} fill="var(--accent)" fontSize={9} fontWeight={700}>Lean avant</text>
          <text x={150} y={54} fill="var(--skill)" fontSize={9} fontWeight={700}>Protraction</text>
          <JointDot cx={126} cy={110} accent />
          <JointDot cx={100} cy={68} accent />
          <JointDot cx={194} cy={68} />
        </>
      ),
    };
  }

  if (pattern === 'horizontal_push_dyn') {
    return {
      alignmentCue: 'Repère anatomique : mains vers les hanches / bassin',
      cleanCue: 'Descente contrôlée, verrouillage complet + protraction en haut',
      svg: (
        <>
          <line x1={30} y1={122} x2={290} y2={122} stroke="var(--border-strong)" strokeWidth={2.5} strokeLinecap="round" />
          {/* Top position ghost */}
          <line x1={134} y1={120} x2={112} y2={70} stroke="var(--muted)" strokeWidth={2.5} strokeDasharray="3 3" />
          <line x1={112} y1={70} x2={212} y2={74} stroke="var(--muted)" strokeWidth={3} strokeDasharray="3 3" />
          {/* Bottom active position */}
          <line x1={134} y1={120} x2={108} y2={98} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={108} y1={98} x2={216} y2={102} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <line x1={216} y1={102} x2={266} y2={120} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <circle cx={90} cy={95} r={6.5} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
          {/* Up/down motion arrow */}
          <path d="M64 68 L64 98 M59 74 L64 68 L69 74 M59 92 L64 98 L69 92" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={32} y={86} fill="var(--accent)" fontSize={8.5} fontWeight={700}>ROM</text>
          <text x={156} y={58} fill="var(--skill)" fontSize={9} fontWeight={700}>Mains → hanches</text>
          <JointDot cx={134} cy={120} accent />
          <JointDot cx={108} cy={98} accent />
          <JointDot cx={216} cy={102} />
        </>
      ),
    };
  }

  if (pattern === 'vertical_push') {
    const usesWall = id.includes('wall');
    return {
      alignmentCue: 'Trajectoire en triangle (tête devant les mains)',
      cleanCue: 'Coudes serrés ~45°, extension complète oreilles entre les bras',
      svg: (
        <>
          <line x1={40} y1={130} x2={275} y2={130} stroke="var(--border-strong)" strokeWidth={2.5} strokeLinecap="round" />
          {usesWall ? (
            <line x1={212} y1={14} x2={212} y2={130} stroke="var(--border-strong)" strokeWidth={3} strokeLinecap="round" />
          ) : null}
          {/* Inverted body bent elbows */}
          <line x1={146} y1={128} x2={132} y2={98} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={132} y1={98} x2={162} y2={84} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={162} y1={84} x2={172} y2={48} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <line x1={172} y1={48} x2={usesWall ? 206 : 178} y2={20} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <circle cx={142} cy={110} r={6.5} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
          {/* Head touch point indicator */}
          <circle cx={118} cy={124} r={3} fill="var(--accent)" />
          <line x1={146} y1={128} x2={118} y2={124} stroke="var(--accent)" strokeWidth={1.2} strokeDasharray="2 2" />
          <path d="M98 106 L98 70 M93 76 L98 70 L103 76" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={52} y={92} fill="var(--accent)" fontSize={9} fontWeight={700}>Poussée</text>
          <text x={48} y={120} fill="var(--skill)" fontSize={8.5} fontWeight={700}>Sommet tête</text>
          <JointDot cx={146} cy={128} accent />
          <JointDot cx={132} cy={98} />
          <JointDot cx={162} cy={84} accent />
        </>
      ),
    };
  }

  if (pattern === 'explosive_pull') {
    return {
      alignmentCue: 'Trajectoire en J autour de la barre · zéro chicken wing',
      cleanCue: 'Transition symétrique poitrine → barre, jamais à l’échec',
      svg: (
        <>
          <line x1={80} y1={52} x2={240} y2={52} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          {/* Athlete pulling above bar */}
          <line x1={154} y1={52} x2={132} y2={76} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={132} y1={76} x2={156} y2={92} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={156} y1={92} x2={160} y2={124} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <circle cx={154} cy={38} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
          {/* Explosive J arc */}
          <path d="M188 118 Q212 72 178 44" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeDasharray="4 3" />
          <path d="M183 41 L176 44 L180 50" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={200} y={82} fill="var(--accent)" fontSize={9} fontWeight={700}>Arc en J</text>
          <JointDot cx={154} cy={52} accent />
          <JointDot cx={156} cy={92} />
        </>
      ),
    };
  }

  if (pattern === 'vertical_pull') {
    return {
      alignmentCue: 'Dépression scapulaire avant flexion des coudes',
      cleanCue: 'Menton franchement au-dessus, extension complète en bas',
      svg: (
        <>
          <line x1={85} y1={28} x2={235} y2={28} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          {/* Top chin over bar */}
          <line x1={160} y1={28} x2={136} y2={58} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={136} y1={58} x2={158} y2={62} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={158} y1={62} x2={160} y2={106} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <line x1={160} y1={106} x2={160} y2={132} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <circle cx={160} cy={42} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
          {/* Belt weight */}
          <rect x={150} y={108} width={20} height={14} rx={4} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.8} />
          {/* Vertical line */}
          <path d="M196 106 L196 42 M191 48 L196 42 L201 48" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={204} y={76} fill="var(--accent)" fontSize={9} fontWeight={700}>Strict</text>
          <text x={66} y={44} fill="var(--skill)" fontSize={8.5} fontWeight={700}>Menton &gt;</text>
          <JointDot cx={160} cy={28} accent />
          <JointDot cx={158} cy={62} accent />
        </>
      ),
    };
  }

  if (pattern === 'weighted_dip_push') {
    return {
      alignmentCue: 'Buste légèrement penché · épaules basses et stables',
      cleanCue: 'Épaule sous/au niveau du coude, zéro balancement en bas',
      svg: (
        <>
          <line x1={96} y1={72} x2={224} y2={72} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          {/* Horizontal shoulder=elbow reference */}
          <line x1={74} y1={72} x2={140} y2={72} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="3 3" opacity={0.8} />
          {/* Bottom strict dip */}
          <line x1={160} y1={72} x2={132} y2={76} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={132} y1={76} x2={156} y2={92} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={156} y1={92} x2={166} y2={116} stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <circle cx={158} cy={52} r={7} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
          {/* Belt weight */}
          <rect x={156} y={118} width={20} height={14} rx={4} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.8} />
          <text x={42} y={66} fill="var(--accent)" fontSize={8.5} fontWeight={700}>Épaule ≤ coude</text>
          <path d="M210 92 L210 48 M205 54 L210 48 L215 54" fill="none" stroke="var(--skill)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={218} y={74} fill="var(--skill)" fontSize={9} fontWeight={700}>Lock</text>
          <JointDot cx={160} cy={72} accent />
          <JointDot cx={132} cy={76} />
          <JointDot cx={156} cy={92} accent />
        </>
      ),
    };
  }

  if (pattern === 'front_lever_pull') {
    return {
      alignmentCue: 'Bonus #6 uniquement · 3–4 séries propres, jamais à l’échec',
      cleanCue: 'Bras tendus, épaules rétractées/déprimées, hanches hautes',
      svg: (
        <>
          <line x1={80} y1={24} x2={240} y2={24} stroke="var(--muted)" strokeWidth={4} strokeLinecap="round" />
          {/* Horizontal reference line */}
          <line x1={90} y1={86} x2={236} y2={86} stroke="var(--skill)" strokeWidth={1.3} strokeDasharray="3 3" opacity={0.7} />
          {/* Arms */}
          <line x1={124} y1={24} x2={112} y2={86} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          {/* Back horizontal */}
          <line x1={112} y1={86} x2={198} y2={86} stroke="var(--ink)" strokeWidth={5.5} strokeLinecap="round" />
          {/* Tuck / Adv Tuck knees */}
          <line x1={198} y1={86} x2={212} y2={62} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <line x1={212} y1={62} x2={238} y2={64} stroke="var(--ink)" strokeWidth={4} strokeLinecap="round" />
          <circle cx={96} cy={84} r={6.5} fill="none" stroke="var(--ink)" strokeWidth={2.3} />
          <text x={136} y={76} fill="var(--accent)" fontSize={9} fontWeight={700}>Dos plat &amp; gainé</text>
          <JointDot cx={124} cy={24} accent />
          <JointDot cx={112} cy={86} accent />
          <JointDot cx={198} cy={86} />
        </>
      ),
    };
  }

  if (pattern === 'core_compression') {
    return {
      alignmentCue: 'Bas du dos plaqué · rétroversion active du bassin',
      cleanCue: 'Expiration longue, aucune cambrure lombaire',
      svg: (
        <>
          <line x1={32} y1={116} x2={288} y2={116} stroke="var(--border-strong)" strokeWidth={2.5} strokeLinecap="round" />
          {/* Hollow curve */}
          <path d="M84 82 Q160 124 242 74" fill="none" stroke="var(--ink)" strokeWidth={5} strokeLinecap="round" />
          <circle cx={72} cy={78} r={6.5} fill="none" stroke="var(--ink)" strokeWidth={2.3} />
          <path d="M160 94 L160 112 M155 107 L160 112 L165 107" fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={118} y={64} fill="var(--skill)" fontSize={9} fontWeight={700}>Compression active</text>
          <JointDot cx={160} cy={104} accent />
          <JointDot cx={116} cy={96} />
          <JointDot cx={208} cy={93} />
        </>
      ),
    };
  }

  // Warmup & prehab clean schematic
  return {
    alignmentCue: pattern === 'warmup' ? 'Amplitude douce et progressive sans douleur' : 'Contrôle lent (3–4 s) pour renforcer les tendons',
    cleanCue: 'Zéro à-coup, respiration calme et fluide',
    svg: (
      <>
        <circle cx={160} cy={70} r={42} fill="none" stroke="var(--border-strong)" strokeWidth={2} strokeDasharray="5 5" />
        <path d="M126 70 A34 34 0 0 1 186 48" fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" />
        <path d="M180 42 L188 49 L179 53" fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M194 70 A34 34 0 0 1 134 92" fill="none" stroke="var(--skill)" strokeWidth={3} strokeLinecap="round" />
        <path d="M140 98 L132 91 L141 87" fill="none" stroke="var(--skill)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={160} cy={70} r={10} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} />
        <text x={122} y={128} fill="var(--muted)" fontSize={9} fontWeight={700}>Mobilité &amp; Préhab</text>
      </>
    ),
  };
}

export function ExerciseDiagram({ exercise }: ExerciseDiagramProps) {
  const meta = buildDiagram(exercise);

  return (
    <div
      id={`exercise-diagram-${exercise.id}`}
      className="overflow-hidden rounded-2xl border"
      style={{
        backgroundColor: 'var(--surface-muted)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-center justify-center px-3 py-2">
        <svg
          viewBox="0 0 320 144"
          className="h-[136px] w-full max-w-[320px]"
          role="img"
          aria-label={`Schéma biomécanique pour ${exercise.shortName}`}
        >
          {meta.svg}
        </svg>
      </div>
      <div
        className="grid grid-cols-1 gap-1 border-t px-3 py-2 text-[11px] sm:grid-cols-2"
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
