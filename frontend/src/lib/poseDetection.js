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
      'Shift weight to left leg, bend right knee, and place right foot sole on inner left thigh or calf.',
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
      'Step feet wide apart (about 3-4 feet).',
      'Turn right foot out 90°, left foot slightly inward.',
      'Bend front right knee until right thigh is almost parallel to ground (knee directly over ankle).',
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
export function evaluatePosture(landmarks, asanaId, aspect = 1) {
  const jointAngle = (a, b, c) => calculateAngle(a, b, c, aspect);
  const required = [11, 12, 23, 24, 25, 26, 27, 28];
  if (asanaId !== 'tadasana') required.push(15, 16);
  if (asanaId === 'bhujangasana') required.push(13, 14);
  const visible = required.every(index => {
    const pt = landmarks?.[index];
    return pt && Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.visibility >= 0.6 && pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1;
  });
  if (!visible || !YOGA_ASANAS.some(asana => asana.id === asanaId)) {
    return {
      score: 0,
      checks: [],
      feedbackText: 'Camera feed active: Stand back so your full body is visible in the frame.',
      isReady: false,
      jointsInView: false,
    };
  }

  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const leftElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
  const rightElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
  const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
  const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
  const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
  const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

  // Midpoints for central torso spine calculation
  const midShoulder = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
  };
  const midHip = {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2,
  };
  const midKnee = {
    x: (leftKnee.x + rightKnee.x) / 2,
    y: (leftKnee.y + rightKnee.y) / 2,
  };

  const checks = [];

  if (asanaId === 'tadasana') {
    // 1. Spine Straightness: Angle of Shoulder - Hip - Knee
    const spineAngle = jointAngle(midShoulder, midHip, midKnee);
    const upright = midHip.y > midShoulder.y && midKnee.y > midHip.y &&
      (midHip.y - midShoulder.y) > Math.abs(midHip.x - midShoulder.x) * aspect;
    const spinePassed = upright && spineAngle >= 165;
    checks.push({
      id: 'spine',
      jointIndex: POSE_LANDMARKS.LEFT_HIP,
      name: 'Spine Straightness (रीढ़ की सीध)',
      passed: spinePassed,
      current: `${spineAngle}°`,
      target: '170° - 180°',
      advice: spinePassed ? 'Spine is beautifully aligned!' : 'Straighten your upper torso and engage your core.',
    });

    // 2. Shoulder Level Symmetry
    const shoulderDiff = Math.abs(leftShoulder.y - rightShoulder.y);
    const shouldersLevel = shoulderDiff < 0.06;
    checks.push({
      id: 'shoulders',
      jointIndex: POSE_LANDMARKS.LEFT_SHOULDER,
      name: 'Shoulders Level (कंधों का संतुलन)',
      passed: shouldersLevel,
      current: shouldersLevel ? 'Balanced' : 'Tilted',
      target: 'Even horizontal line',
      advice: shouldersLevel ? 'Shoulders are level and relaxed.' : 'Level both shoulders, avoid tilting to one side.',
    });

    // 3. Legs Straight
    const leftLegAngle = jointAngle(leftHip, leftKnee, leftAnkle);
    const rightLegAngle = jointAngle(rightHip, rightKnee, rightAnkle);
    const legsStraight = leftLegAngle >= 160 && rightLegAngle >= 160;
    checks.push({
      id: 'legs',
      jointIndex: POSE_LANDMARKS.LEFT_KNEE,
      name: 'Legs Straight & Grounded (पैरों की स्थिरता)',
      passed: legsStraight,
      current: `${Math.round((leftLegAngle + rightLegAngle) / 2)}°`,
      target: '170° - 180°',
      advice: legsStraight ? 'Firmly rooted like a mountain.' : 'Straighten your knees without locking them.',
    });
  } else if (asanaId === 'vrikshasana') {
    // 1. Standing Leg Straight
    const leftLeg = jointAngle(leftHip, leftKnee, leftAnkle);
    const rightLeg = jointAngle(rightHip, rightKnee, rightAnkle);
    // Identify which leg is standing (the straighter one)
    const isLeftStanding = leftLeg > rightLeg;
    const standingAngle = isLeftStanding ? leftLeg : rightLeg;
    const bentAngle = isLeftStanding ? rightLeg : leftLeg;

    const standingLegOk = standingAngle >= 160;
    checks.push({
      id: 'standingLeg',
      jointIndex: isLeftStanding ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE,
      name: 'Supporting Leg Steady (आधार पैर)',
      passed: standingLegOk,
      current: `${standingAngle}°`,
      target: '165° - 180°',
      advice: standingLegOk ? 'Supporting leg is strong and solid.' : 'Engage your thigh to keep standing leg firm.',
    });

    // 2. Bent Knee
    const bentKneeOk = bentAngle >= 35 && bentAngle <= 90;
    checks.push({
      id: 'bentKnee',
      jointIndex: isLeftStanding ? POSE_LANDMARKS.RIGHT_KNEE : POSE_LANDMARKS.LEFT_KNEE,
      name: 'Bent Knee Turn-out (मोड़ा हुआ घुटना)',
      passed: bentKneeOk,
      current: `${bentAngle}°`,
      target: '40° - 85°',
      advice: bentKneeOk ? 'Great knee abduction!' : 'Rest foot on inner thigh or calf, turning knee outward.',
    });

    // 3. Hands in Namaste / Overhead
    const handsTogether = Math.abs(leftWrist.x - rightWrist.x) < 0.16 && Math.abs(leftWrist.y - rightWrist.y) < 0.12;
    checks.push({
      id: 'namaste',
      jointIndex: POSE_LANDMARKS.LEFT_WRIST,
      name: 'Anjali Mudra (हाथ नमस्कार मुद्रा में)',
      passed: handsTogether,
      current: handsTogether ? 'Joined' : 'Separated',
      target: 'Palms touching',
      advice: handsTogether ? 'Hands united in steady prayer mudra.' : 'Bring palms together at heart center or overhead.',
    });

    // 4. Torso Balance
    const spineAngle = jointAngle(midShoulder, midHip, { x: midHip.x, y: midHip.y + 0.5 });
    const balanceOk = spineAngle >= 160 && spineAngle <= 200;
    checks.push({
      id: 'balance',
      jointIndex: POSE_LANDMARKS.LEFT_SHOULDER,
      name: 'Central Balance (संतुलन)',
      passed: balanceOk,
      current: balanceOk ? 'Centered' : 'Wobbling',
      target: 'Vertical center line',
      advice: balanceOk ? 'Focused and centered.' : 'Fix your gaze on a steady object ahead to stabilize.',
    });
  } else if (asanaId === 'virabhadrasana') {
    // 1. Front Knee Angle ~90°
    const leftKneeAngle = jointAngle(leftHip, leftKnee, leftAnkle);
    const rightKneeAngle = jointAngle(rightHip, rightKnee, rightAnkle);
    const frontKneeAngle = Math.min(leftKneeAngle, rightKneeAngle);
    const frontKneeOk = frontKneeAngle >= 78 && frontKneeAngle <= 108;
    checks.push({
      id: 'frontKnee',
      jointIndex: leftKneeAngle < rightKneeAngle ? POSE_LANDMARKS.LEFT_KNEE : POSE_LANDMARKS.RIGHT_KNEE,
      name: 'Front Knee Flexion (आगे का घुटना 90°)',
      passed: frontKneeOk,
      current: `${frontKneeAngle}°`,
      target: '85° - 100°',
      advice: frontKneeOk ? 'Ideal 90-degree deep bend!' : 'Lower hips until front knee is over the ankle at 90°.',
    });

    // 2. Back Leg Straight
    const backKneeAngle = Math.max(leftKneeAngle, rightKneeAngle);
    const backLegOk = backKneeAngle >= 155;
    checks.push({
      id: 'backLeg',
      jointIndex: leftKneeAngle < rightKneeAngle ? POSE_LANDMARKS.RIGHT_KNEE : POSE_LANDMARKS.LEFT_KNEE,
      name: 'Back Leg Extension (पीछे का पैर सीधा)',
      passed: backLegOk,
      current: `${backKneeAngle}°`,
      target: '160° - 180°',
      advice: backLegOk ? 'Back leg extended with power.' : 'Keep back heel pressed firmly into the floor.',
    });

    // 3. Arms Outstretched Parallel
    const leftArmAngle = jointAngle(leftHip, leftShoulder, leftWrist);
    const rightArmAngle = jointAngle(rightHip, rightShoulder, rightWrist);
    const armsOk = leftArmAngle >= 75 && leftArmAngle <= 115 && rightArmAngle >= 75 && rightArmAngle <= 115;
    checks.push({
      id: 'arms',
      jointIndex: POSE_LANDMARKS.LEFT_SHOULDER,
      name: 'Arms Horizontal (भुजाएं समानांतर)',
      passed: armsOk,
      current: `${Math.round((leftArmAngle + rightArmAngle) / 2)}°`,
      target: '85° - 100°',
      advice: armsOk ? 'Arms parallel like warrior blades.' : 'Raise arms parallel to shoulders and ground.',
    });
  } else if (asanaId === 'utkatasana') {
    // 1. Knees Bent (Chair Sit ~ 95° - 125°)
    const leftKneeAngle = jointAngle(leftHip, leftKnee, leftAnkle);
    const rightKneeAngle = jointAngle(rightHip, rightKnee, rightAnkle);
    const avgKneeAngle = Math.round((leftKneeAngle + rightKneeAngle) / 2);
    const kneesBentOk = avgKneeAngle >= 95 && avgKneeAngle <= 125;
    checks.push({
      id: 'chairKnees',
      jointIndex: POSE_LANDMARKS.LEFT_KNEE,
      name: 'Knees Deep Bend (कुर्सी की तरह घुटने मोड़ें)',
      passed: kneesBentOk,
      current: `${avgKneeAngle}°`,
      target: '100° - 120°',
      advice: kneesBentOk ? 'Perfect deep chair sit!' : 'Bend knees deeper and push hips backward as if sitting.',
    });

    // 2. Arms Raised Overhead
    const leftArmAngle = jointAngle(leftHip, leftShoulder, leftWrist);
    const rightArmAngle = jointAngle(rightHip, rightShoulder, rightWrist);
    const avgArmAngle = Math.round((leftArmAngle + rightArmAngle) / 2);
    const armsRaisedOk = avgArmAngle >= 140;
    checks.push({
      id: 'chairArms',
      jointIndex: POSE_LANDMARKS.LEFT_WRIST,
      name: 'Arms Reaching Upward (भुजाएं ऊपर खींची हुई)',
      passed: armsRaisedOk,
      current: `${avgArmAngle}°`,
      target: '145° - 180°',
      advice: armsRaisedOk ? 'Arms reaching powerfully upward.' : 'Lift arms straight up past ears, framing your face.',
    });

    // 3. Spine Elongation
    const spineAngle = jointAngle(midShoulder, midHip, midKnee);
    const spineOk = spineAngle >= 145 && spineAngle <= 185;
    checks.push({
      id: 'chairSpine',
      jointIndex: POSE_LANDMARKS.LEFT_HIP,
      name: 'Spine Long & Diagonal (रीढ़ का सीधा फैलाव)',
      passed: spineOk,
      current: `${spineAngle}°`,
      target: '150° - 180°',
      advice: spineOk ? 'Spine is elongated and strong.' : 'Engage core to avoid rounding your lower back.',
    });
  } else if (asanaId === 'bhujangasana') {
    // 1. Upper Spine Extension (Chest Elevated)
    const spineAngle = jointAngle(midShoulder, midHip, midKnee);
    const legsAlongMat = Math.abs(leftHip.x - leftAnkle.x) * aspect > Math.abs(leftHip.y - leftAnkle.y);
    const chestLiftedOk = legsAlongMat && midShoulder.y < midHip.y && spineAngle >= 125 && spineAngle <= 165;
    checks.push({
      id: 'cobraChest',
      jointIndex: POSE_LANDMARKS.LEFT_SHOULDER,
      name: 'Chest Elevation (छाती का उठान)',
      passed: chestLiftedOk,
      current: `${spineAngle}°`,
      target: '135° - 160°',
      advice: chestLiftedOk ? 'Majestic cobra arch!' : 'Inhale and gently lift chest off the mat using back muscles.',
    });

    // 2. Elbows Softly Bent & Hugging Ribs
    const leftElbowAngle = jointAngle(leftShoulder, leftElbow, leftWrist);
    const rightElbowAngle = jointAngle(rightShoulder, rightElbow, rightWrist);
    const avgElbow = Math.round((leftElbowAngle + rightElbowAngle) / 2);
    const elbowsOk = avgElbow >= 120 && avgElbow <= 165;
    checks.push({
      id: 'cobraElbows',
      jointIndex: POSE_LANDMARKS.LEFT_ELBOW,
      name: 'Elbows Soft & Tucked (कोहनी हल्की मुड़ी हुई)',
      passed: elbowsOk,
      current: `${avgElbow}°`,
      target: '130° - 160°',
      advice: elbowsOk ? 'Elbows correctly tucked beside ribs.' : 'Keep slight bend in elbows, avoid locking joints.',
    });

    // 3. Legs Grounded Straight
    const leftLeg = jointAngle(leftHip, leftKnee, leftAnkle);
    const rightLeg = jointAngle(rightHip, rightKnee, rightAnkle);
    const avgLeg = Math.round((leftLeg + rightLeg) / 2);
    const legsGroundedOk = avgLeg >= 155;
    checks.push({
      id: 'cobraLegs',
      jointIndex: POSE_LANDMARKS.LEFT_ANKLE,
      name: 'Legs Grounded Straight (पैर ज़मीन पर सीधे)',
      passed: legsGroundedOk,
      current: `${avgLeg}°`,
      target: '160° - 180°',
      advice: legsGroundedOk ? 'Lower body grounded and stable.' : 'Keep thighs and tops of feet firmly pressed to mat.',
    });
  } else {
    // General posture
    const spineAngle = jointAngle(midShoulder, midHip, midKnee);
    const spineOk = spineAngle >= 140 && spineAngle <= 185;
    checks.push({
      id: 'generalSpine',
      jointIndex: POSE_LANDMARKS.LEFT_HIP,
      name: 'Spinal Alignment',
      passed: spineOk,
      current: `${spineAngle}°`,
      target: '150° - 180°',
      advice: spineOk ? 'Posture is well formed.' : 'Lengthen your spine, roll shoulders back.',
    });
  }

  // Calculate score
  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  let feedbackText = 'Shabaash! Uttam alignment. Hold this pose!';
  let primaryCorrection = '';

  const failedCheck = checks.find((c) => !c.passed);
  if (failedCheck) {
    feedbackText = failedCheck.advice;
    primaryCorrection = failedCheck.name;
  }

  return {
    score,
    checks,
    feedbackText,
    primaryCorrection,
    isReady: passedCount === checks.length,
    jointsInView: true,
  };
}

import { getPoseLandmarker } from './mediapipePoseClient.js';

let prevLandmarks = null;
let lastVideoTimestamp = -1;

export function resetPoseSmoothing() {
  prevLandmarks = null;
  lastVideoTimestamp = -1;
}

export function detectPoseFromVideo(videoElement, selectedAsanaId = 'tadasana') {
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
      visibility: lm.visibility ?? lm.presence ?? 0,
    }));

    // Temporal Exponential Moving Average smoothing (alpha = 0.35)
    if (!prevLandmarks || prevLandmarks.length !== raw.length) {
      prevLandmarks = raw;
      return raw;
    }

    const smoothed = raw.map((pt, i) => {
      const p = prevLandmarks[i] || pt;
      return {
        x: p.x * 0.65 + pt.x * 0.35,
        y: p.y * 0.65 + pt.y * 0.35,
        z: (p.z ?? 0) * 0.65 + (pt.z ?? 0) * 0.35,
        visibility: pt.visibility,
      };
    });

    prevLandmarks = smoothed;
    return smoothed;
  } catch (err) {
    console.warn('MediaPipe pose detection frame error:', err);
    return null;
  }
}

/**
 * Draw interactive color-coded skeleton on canvas with live joint angle degree badges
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
    if (!ptA || !ptB) return;

    const hasIssue = failedIds.has(idxA) || failedIds.has(idxB);

    renderCtx.beginPath();
    renderCtx.moveTo(ptA.x * renderW, ptA.y * renderH);
    renderCtx.lineTo(ptB.x * renderW, ptB.y * renderH);
    renderCtx.lineWidth = 4;
    renderCtx.strokeStyle = hasIssue ? 'rgba(239, 68, 68, 0.85)' : 'rgba(16, 185, 129, 0.9)';
    renderCtx.lineCap = 'round';
    renderCtx.stroke();
  });

  // 2. Draw Joint Landmarks
  Object.values(POSE_LANDMARKS).forEach((idx) => {
    const pt = landmarks[idx];
    if (!pt) return;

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
    renderCtx.fillStyle = isFailed ? '#EF4444' : isPassed ? '#10B981' : '#F59E0B';
    renderCtx.fill();
    renderCtx.lineWidth = 2;
    renderCtx.strokeStyle = '#FFFFFF';
    renderCtx.stroke();
  });

  // 3. Draw Real-Time Angle Badges Next to Key Active Joints
  checks.forEach((chk) => {
    const pt = landmarks[chk.jointIndex];
    if (!pt) return;

    const x = pt.x * renderW;
    const y = pt.y * renderH;

    const badgeText = `${chk.current} (${chk.target})`;
    renderCtx.font = 'bold 10px sans-serif';
    const textWidth = renderCtx.measureText(badgeText).width;

    const badgeX = Math.min(renderW - textWidth - 14, Math.max(10, x + 12));
    const badgeY = Math.min(renderH - 10, Math.max(20, y - 8));

    // Pill background
    renderCtx.beginPath();
    renderCtx.roundRect(badgeX - 4, badgeY - 12, textWidth + 8, 16, 6);
    renderCtx.fillStyle = chk.passed ? 'rgba(16, 185, 129, 0.92)' : 'rgba(239, 68, 68, 0.92)';
    renderCtx.fill();

    // Text
    renderCtx.fillStyle = '#FFFFFF';
    renderCtx.fillText(badgeText, badgeX, badgeY);
  });
}
