/**
 * Himalayan Yoga Posture Analysis & Real-Time Geometry Engine
 * Evaluates joint angles, spine straightness, knee flexion, and arm elevation.
 */

// Joint Indices matching standard MediaPipe 33-landmark pose topology
export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
};

// Skeleton Bone Connections [Joint A, Joint B]
export const SKELETON_CONNECTIONS = [
  // Torso
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.RIGHT_SHOULDER],
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_HIP],
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_HIP],
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.RIGHT_HIP],
  // Left Arm
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_ELBOW],
  [POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.LEFT_WRIST],
  // Right Arm
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_ELBOW],
  [POSE_LANDMARKS.RIGHT_ELBOW, POSE_LANDMARKS.RIGHT_WRIST],
  // Left Leg
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.LEFT_KNEE],
  [POSE_LANDMARKS.LEFT_KNEE, POSE_LANDMARKS.LEFT_ANKLE],
  // Right Leg
  [POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.RIGHT_KNEE],
  [POSE_LANDMARKS.RIGHT_KNEE, POSE_LANDMARKS.RIGHT_ANKLE],
];

/**
 * Calculate 2D angle (in degrees) at joint B between points A and C
 */
export function calculateAngle(pointA, pointB, pointC, aspect = 1) {
  if (!pointA || !pointB || !pointC) return NaN;
  const radians =
    Math.atan2(pointC.y - pointB.y, (pointC.x - pointB.x) * aspect) -
    Math.atan2(pointA.y - pointB.y, (pointA.x - pointB.x) * aspect);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) {
    angle = 360 - angle;
  }
  return Math.round(angle);
}

/**
 * Curated Asanas with physiological targets and clinical wellness benefits
 */
export const YOGA_ASANAS = [
  {
    id: 'tadasana',
    name: 'Tadasana (Mountain Pose)',
    hindiName: 'ताड़ासन (पर्वतासन)',
    difficulty: 'Beginner',
    benefits: 'Corrects mountain posture, aligns the spine, relieves fatigue, and steadies breathing.',
    precautions: 'If feeling dizzy or lightheaded, practice against a wall.',
    targetHoldsSec: 15,
    keyFocus: 'Straight spine, level shoulders, feet firmly rooted.',
    steps: [
      'Stand erect with feet together or slightly apart.',
      'Distribute body weight equally on both feet.',
      'Keep your spine erect, shoulders relaxed and rolled back.',
      'Stretch arms upwards or keep by your side, breathing slowly.',
    ],
  },
  {
    id: 'vrikshasana',
    name: 'Vrikshasana (Tree Pose)',
    hindiName: 'वृक्षासन',
    difficulty: 'Intermediate',
    benefits: 'Improves neuro-muscular balance, hip opening, ankle strength, and mental focus.',
    precautions: 'Avoid if having acute knee or migraine pain.',
    targetHoldsSec: 10,
    keyFocus: 'Supporting leg straight, opposite knee turned out, hands in Namaste.',
    steps: [
      'Shift weight to one leg. Rest the other foot on the inner calf or thigh, away from the knee.',
      'Ensure the right knee points outward away from body.',
      'Bring hands together in Anjali Mudra (Namaste) at chest or overhead.',
      'Fix your gaze on a steady point ahead and breathe steadily.',
    ],
  },
  {
    id: 'virabhadrasana',
    name: 'Virabhadrasana II (Warrior Pose)',
    hindiName: 'वीरभद्रासन',
    difficulty: 'Intermediate',
    benefits: 'Builds stamina for steep mountain trails, strengthens thighs, knees, and opens chest.',
    precautions: 'Avoid with recent knee injury or high blood pressure.',
    targetHoldsSec: 10,
    keyFocus: 'Front knee bent at 90°, back leg extended, arms parallel to floor.',
    steps: [
      'Step your feet comfortably apart.',
      'Turn right foot out 90°, left foot slightly inward.',
      'Bend the front knee comfortably, keeping it over the ankle.',
      'Extend arms parallel to the floor, gaze past right fingertips.',
    ],
  },
  {
    id: 'utkatasana',
    name: 'Utkatasana (Chair Pose)',
    hindiName: 'उत्कटासन',
    difficulty: 'Intermediate',
    benefits: 'Strengthens quadriceps, calves, and ankles, stimulates abdominal organs and heart.',
    precautions: 'Do not practice with severe lower back pain or knee arthritis.',
    targetHoldsSec: 10,
    keyFocus: 'Knees bent ~110°, hips lowered as if sitting, arms reaching skyward.',
    steps: [
      'Stand in Tadasana. Inhale and raise arms perpendicular to floor.',
      'Exhale and bend knees, moving hips back as though sitting on an imaginary chair.',
      'Keep thighs as parallel to floor as comfortable, spine long.',
      'Hold with steady, deep rhythmic breathing.',
    ],
  },
  {
    id: 'bhujangasana',
    name: 'Bhujangasana (Cobra Pose)',
    hindiName: 'भुजंगासन',
    difficulty: 'Beginner',
    benefits: 'Increases spinal flexibility, expands chest and lung capacity, eases lower back stiffness.',
    precautions: 'Avoid during pregnancy or severe abdominal hernia.',
    targetHoldsSec: 12,
    keyFocus: 'Chest elevated, shoulders drawn away from ears, slight elbow bend.',
    steps: [
      'Lie prone on stomach with toes flat on floor and forehead resting on mat.',
      'Place palms beside shoulders on floor.',
      'Inhale and slowly lift head, chest, and upper abdomen, keeping elbows slightly bent.',
      'Draw shoulders down and back, feeling chest expand.',
    ],
  },
];

/**
 * Evaluate user's landmarks against specific asana criteria
 */
// The camera observes a 2D projection. Each check describes only visible geometry.
function inView(p) {
  return p && p.visibility>=.6 && (p.presence ?? 1)>=.6 &&
    Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
}

export function evaluatePosture(landmarks, id, aspect = 1) {
  const missing = reason => ({isReady:false,jointsInView:false,checks:[],reason});
  if (!landmarks || !YOGA_ASANAS.some(a=>a.id===id) || !Number.isFinite(aspect) || aspect<=0) return missing('frame');
  const visible = i=>inView(landmarks[i]);
  const dist = (p,q)=>Math.hypot((p.x-q.x)*aspect,p.y-q.y);
  const angle = (a,b,c)=>calculateAngle(a,b,c,aspect);
  const mid = (a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const checks=[];
  const check=(name,jointIndex,passed,degrees)=>checks.push({id:name,jointIndex,passed,current:Number.isFinite(degrees)?Math.round(degrees)+'°':''});
  const sideView=id==='bhujangasana' || id==='utkatasana';
  const sides=[0,1].map(offset=>{
    const ids=[11,13,15,23,25,27].map(i=>i+offset);
    const [shoulder,elbow,wrist,hip,knee,ankle]=ids.map(i=>landmarks[i]);
    const needed=id==='tadasana' ? [ids[0],...ids.slice(3)] : ids;
    const weight=needed.every(visible)?Math.min(...needed.map(i=>Math.min(landmarks[i].visibility,landmarks[i].presence??1))):0;
    return {offset,weight,shoulder,elbow,wrist,hip,knee,ankle};
  });
  const best=sides[0].weight>=sides[1].weight?sides[0]:sides[1];
  const used=sideView?[best]:sides;
  if (used.some(side=>!side.weight)) {
    if (!visible(27) && !visible(28)) return missing('feet');
    if (id!=='tadasana' && !visible(15) && !visible(16)) return missing('hands');
    return missing('frame');
  }
  const visibility=Math.min(...used.map(s=>s.weight));
  if(visibility<.75)return {...missing('signal'),visibility};
  for(const side of used) {
    const {shoulder,elbow,wrist,hip,knee,ankle}=side;
    if(dist(shoulder,hip)<.085 || dist(hip,knee)<.035 || dist(knee,ankle)<.035) return missing('distance');
    if(id!=='tadasana' && (dist(shoulder,elbow)<.018 || dist(elbow,wrist)<.018)) return missing('hands');
    side.bend=angle(hip,knee,ankle);
  }

  const [a,b]=sides;
  if(sideView) {
    const {offset:o,shoulder,elbow,wrist,hip,knee,ankle,bend}=best;
    const torso=dist(shoulder,hip);
    if(visible(11) && visible(12) && Math.abs(a.shoulder.x-b.shoulder.x)*aspect>torso*.62) return missing('side');
    if(id==='utkatasana'){
      check('chairKnees',25+o,bend>=95 && bend<=145 && hip.y<knee.y && knee.y<ankle.y,bend);
      check('chairArms',15+o,wrist.y<shoulder.y && angle(hip,shoulder,wrist)>=135,angle(hip,shoulder,wrist));
      check('upright',11+o,hip.y-shoulder.y>torso*.55);
    } else {
      const reach=angle(shoulder,elbow,wrist);
      check('floor',27+o,Math.abs(hip.y-ankle.y)<dist(hip,ankle)*.34 && bend>=150,bend);
      check('chest',11+o,hip.y-shoulder.y>torso*.25 && (shoulder.x-hip.x)*(ankle.x-hip.x)<0);
      check('elbows',13+o,reach>=95 && reach<=170 && wrist.y>shoulder.y && Math.abs(wrist.y-hip.y)<torso*.55,reach);
    }
  } else {
    const hip=mid(a.hip,b.hip), shoulder=mid(a.shoulder,b.shoulder);
    const torso=dist(hip,shoulder);
    if(Math.abs(a.shoulder.x-b.shoulder.x)*aspect<torso*.28) return missing('front');
    check('upright',23,hip.y>shoulder.y && Math.abs(hip.x-shoulder.x)*aspect<torso*.32 && sides.every(s=>s.ankle.y>s.hip.y));
    if(id==='tadasana') {
      check('level',11,Math.abs(a.shoulder.y-b.shoulder.y)<torso*.19);
      const leg=a.bend<b.bend?a:b;
      check('legs',25+leg.offset,leg.bend>=160 && sides.every(s=>s.ankle.y>s.knee.y && s.knee.y>s.hip.y),leg.bend);
    } else {
      const [bent,straight]=a.bend<b.bend?[a,b]:[b,a];
      check('support',25+straight.offset,straight.bend>=155 && straight.ankle.y>straight.knee.y,straight.bend);
      if(id==='vrikshasana'){
        check('tree',25+bent.offset,bent.bend>=25 && bent.bend<=100 &&
          bent.ankle.y<straight.ankle.y-torso*.25 && Math.abs(bent.ankle.x-straight.knee.x)*aspect<torso*.55,bent.bend);
        check('handsTogether',15,dist(a.wrist,b.wrist)<torso*.45 && Math.max(a.wrist.y,b.wrist.y)<hip.y-torso*.4);
      } else {
        check('lunge',25+bent.offset,bent.bend>=75 && bent.bend<=115 && dist(a.ankle,b.ankle)>torso*1.4 && Math.abs(a.ankle.y-b.ankle.y)<torso*.4,bent.bend);
        const off=sides.find(s=>Math.abs(s.wrist.y-s.shoulder.y)>torso*.32 || angle(s.shoulder,s.elbow,s.wrist)<145);
        check('arms',15+(off?.offset??0),!off && (a.wrist.x-shoulder.x)*(b.wrist.x-shoulder.x)<0 && dist(a.wrist,b.wrist)>torso*1.8);
      }
    }
  }
  const failed=checks.find(item=>!item.passed);
  return {checks,isReady:!failed,jointsInView:true,visibility,reason:failed?.id || 'ready',side:sideView?best.offset:null,
    anchors:used.flatMap(s=>[s.shoulder,s.hip,s.knee,s.ankle]).map(p=>[p.x*aspect,p.y])};
}

// Count only consecutive good camera frames after a settling interval.
// Clock gaps, missing joints and changing sides must never earn time.
export function trackHold(previous, assessment, now) {
  const side=assessment.side;
  const anchors=assessment.anchors;
  const moved=anchors&&previous?.anchors&&anchors.some(([x,y],i)=>{
    const p=previous.anchors[i]
    return !p || Math.hypot(x-p[0],y-p[1])>.08
  });
  const continuous=!moved && assessment.isReady && previous?.valid && now>previous.at && now-previous.at<=350 && previous.side===side;
  const since=continuous?previous.since:now;
  const steady=assessment.isReady && now-since>=700;
  return {at:now,since,side,anchors,valid:assessment.isReady,steady,
    elapsed:continuous && steady && previous.steady ? now-previous.at:0};
}

import { getPoseLandmarker } from './mediapipePoseClient.js';

let prevLandmarks = null;
let lastVideoTimestamp = -1;

export function resetPoseSmoothing() {
  prevLandmarks = null;
  lastVideoTimestamp = -1;
}

export function detectPoseFromVideo(videoElement) {
  if (!videoElement || videoElement.readyState < 2) {
    return null;
  }

  const poseLandmarker = getPoseLandmarker();
  if (!poseLandmarker) {
    return null;
  }

  try {
    let now = performance.now();
    if (now <= lastVideoTimestamp) {
      now = lastVideoTimestamp + 1;
    }
    if (now-lastVideoTimestamp>350) prevLandmarks=null;
    lastVideoTimestamp = now;

    const result = poseLandmarker.detectForVideo(videoElement, now);
    if (!result || !result.landmarks || result.landmarks.length === 0 || !result.landmarks[0] || result.landmarks[0].length === 0) {
      prevLandmarks = null;
      // Empty pose result: return null to preserve existing "Camera feed active: Stand back..." message
      return null;
    }

    const detected = result.landmarks[0];
    const raw = detected.map((lm) => ({
      x: lm.x,
      y: lm.y,
      z: lm.z ?? 0,
      visibility: Math.min(lm.visibility ?? lm.presence ?? 0, lm.presence ?? 1),
    }));

    // Smooth small jitter more than intentional movement. Never carry occluded points forward.
    if (!prevLandmarks || prevLandmarks.length !== raw.length) {
      prevLandmarks = raw;
      return raw;
    }

    const smoothed = raw.map((pt, i) => {
      const p = prevLandmarks[i];
      if (!inView(pt) || !inView(p) || Math.hypot(pt.x-p.x,pt.y-p.y)>.12) return pt;
      const blend = Math.min(.82, .3 + 6 * Math.hypot(pt.x-p.x,pt.y-p.y))
      return {
        x: p.x + (pt.x-p.x)*blend,
        y: p.y + (pt.y-p.y)*blend,
        z: (p.z ?? 0)*(1-blend) + (pt.z ?? 0)*blend,
        visibility: pt.visibility,
      };
    });

    prevLandmarks = smoothed;
    return smoothed;
  } catch (err) {
    prevLandmarks = null;
    console.warn('MediaPipe pose detection frame error:', err);
    return null;
  }
}

/**
 * Draw the skeleton using visible joints only
 */
export function drawSkeletonOnCanvas(ctx, landmarks, checks = [], width, height) {
  if (!ctx) return;

  const renderCtx = typeof ctx.getContext === 'function' ? ctx.getContext('2d') : ctx;
  if (!renderCtx) return;

  const renderW = width || (ctx.canvas ? ctx.canvas.width : (ctx.width || 640));
  const renderH = height || (ctx.canvas ? ctx.canvas.height : (ctx.height || 480));

  renderCtx.clearRect(0, 0, renderW, renderH);
  if (!landmarks?.length) return;

  const passedIds = new Set(checks.filter((c) => c.passed).map((c) => c.jointIndex));
  const failedIds = new Set(checks.filter((c) => !c.passed).map((c) => c.jointIndex));

  // 1. Draw Bones / Connections
  SKELETON_CONNECTIONS.forEach(([idxA, idxB]) => {
    const ptA = landmarks[idxA];
    const ptB = landmarks[idxB];
    if (!inView(ptA) || !inView(ptB)) return;

    const hasIssue = failedIds.has(idxA) || failedIds.has(idxB);
    const checked = passedIds.has(idxA) && passedIds.has(idxB);

    renderCtx.beginPath();
    renderCtx.moveTo(ptA.x * renderW, ptA.y * renderH);
    renderCtx.lineTo(ptB.x * renderW, ptB.y * renderH);
    renderCtx.lineWidth = 4;
    renderCtx.strokeStyle = hasIssue ? 'rgba(239, 68, 68, 0.85)' : checked ? 'rgba(16, 185, 129, 0.9)' : 'rgba(226, 232, 240, 0.8)';
    renderCtx.lineCap = 'round';
    renderCtx.stroke();
  });

  // 2. Draw Joint Landmarks
  Object.values(POSE_LANDMARKS).forEach((idx) => {
    const pt = landmarks[idx];
    if (!inView(pt)) return;

    const x = pt.x * renderW;
    const y = pt.y * renderH;
    const isFailed = failedIds.has(idx);
    const isPassed = passedIds.has(idx);

    if (isFailed) {
      renderCtx.beginPath();
      renderCtx.arc(x, y, 14, 0, 2 * Math.PI);
      renderCtx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      renderCtx.fill();
    }

    renderCtx.beginPath();
    renderCtx.arc(x, y, isFailed ? 8 : 6, 0, 2 * Math.PI);
    renderCtx.fillStyle = isFailed ? '#EF4444' : isPassed ? '#10B981' : '#64748B';
    renderCtx.fill();
    renderCtx.lineWidth = 2;
    renderCtx.strokeStyle = '#FFFFFF';
    renderCtx.stroke();
  });

  // Text is rendered beside the mirrored video so it remains readable.
}
