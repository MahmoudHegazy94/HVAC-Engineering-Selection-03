/* HVAC Engineering Selection Engine
   V2 catalog-driven engine.
   Existing Square/Round logic preserved.
   Linear Slot logic is catalog-specific and uses the supplied manufacturer table.
*/
export function calculateTargetNeck(sheetWidthMm, rules) {
  if (sheetWidthMm == null || sheetWidthMm === "") return null;
  const width = Number(sheetWidthMm);
  if (!Number.isFinite(width) || width <= rules.sheet_clearance_mm) return null;
  return width - rules.sheet_clearance_mm;
}

export function evaluatePoint(point, requiredCfm, app, targetNeckMm, rules) {
  const reasons = [];
  const airflowTol = Number(rules.airflow_tolerance_cfm ?? 50);
  if (Math.abs(Number(point.cfm) - Number(requiredCfm)) > airflowTol) {
    reasons.push(`Airflow ${point.cfm} CFM is outside ±${airflowTol} CFM tolerance`);
  }
  const isRule = app.mode === "rule";
  const maxVk = isRule ? Number(app.max_vk) : (app.max_vk != null ? Math.min(Number(rules.max_vk_fpm ?? 900), Number(app.max_vk) + Number(rules.vk_tolerance_fpm ?? 50)) : Number(rules.max_vk_fpm ?? 900));
  const minVk = app.min_vk != null ? Number(app.min_vk) : null;
  if (minVk != null && Number(point.vk_fpm) < minVk) reasons.push(`Vk ${point.vk_fpm} FPM is below minimum ${minVk} FPM`);
  if (Number(point.vk_fpm) > maxVk) reasons.push(`Vk ${point.vk_fpm} FPM exceeds hard maximum ${maxVk} FPM`);
  const maxNc = Number(app.max_nc);
  const minNc = app.min_nc != null ? Number(app.min_nc) : null;
  if (minNc != null && Number(point.nc_upper) < minNc) reasons.push(`NC ${point.nc_band} is below minimum NC${minNc}`);
  if (Number(point.nc_upper) > maxNc) reasons.push(`NC ${point.nc_band} exceeds hard maximum NC${maxNc}`);
  if (targetNeckMm != null && point.physical_neck_mm > targetNeckMm) {
    reasons.push(`Physical neck ${point.physical_neck_mm} mm exceeds target maximum ${targetNeckMm} mm`);
  }
  return { ...point, valid: reasons.length === 0, reasons };
}

export function selectionCriterionFromMode(catalog, mode, appId, rules) {
  if (mode === "rule1") return { id:"rule1", name:"Rule 1 — Vk ≤ 850 FPM / NC ≤ 25", max_vk:850, max_nc:25, mode:"rule" };
  if (mode === "rule2") return { id:"rule2", name:"Rule 2 — Vk 850–2000 FPM / NC 25–45", max_vk:2000, min_vk:850, max_nc:45, min_nc:25, mode:"rule" };
  const app = catalog.applications.find(a => a.id === appId);
  if (!app) throw new Error("Application not found.");
  return { ...app, mode:"application" };
}

export function selectBest(catalog, requiredCfm, appId, sheetWidthMm, rules, mode="application") {
  const app = selectionCriterionFromMode(catalog, mode, appId, rules);
  if (!(requiredCfm > 0)) throw new Error("Required airflow must be positive.");

  const targetNeckMm = calculateTargetNeck(sheetWidthMm, rules);
  const evaluated = catalog.performance.map(p => evaluatePoint(p, requiredCfm, app, targetNeckMm, rules));
  const valid = evaluated.filter(p => p.valid);

  const sizes = [...new Set(valid.map(p => p.listed_size))]
    .sort((a, b) => parseFloat(a) - parseFloat(b));

  if (!sizes.length) {
    return { ok:false, app, targetNeckMm, evaluated, reason:"No valid performance point." };
  }

  const selectedSize = sizes[0];
  const candidates = valid.filter(p => p.listed_size === selectedSize).sort((a,b) => {
    const aShort = a.cfm < requiredCfm, bShort = b.cfm < requiredCfm;
    if (aShort !== bShort) return aShort ? 1 : -1;
    const ae = Math.abs(a.cfm-requiredCfm), be = Math.abs(b.cfm-requiredCfm);
    if (ae !== be) return ae-be;
    const preferredVk = Number(rules.preferred_vk_fpm ?? 800);
    const aPreferred = a.vk_fpm <= preferredVk, bPreferred = b.vk_fpm <= preferredVk;
    if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;
    if (a.vk_fpm !== b.vk_fpm) return a.vk_fpm-b.vk_fpm;
    return a.nc_upper-b.nc_upper;
  });

  return {
    ok:true,
    app,
    targetNeckMm,
    selected:candidates[0],
    evaluated,
    sameSizeValid:candidates,
    rejectedSameSize:evaluated.filter(p => p.listed_size === selectedSize && !p.valid)
  };
}

export function normalizeAirflowToCfm(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Airflow must be positive.");
  return unit === "L/s" ? n * 2.11888 : n;
}

export function calculateCfmPerFt(totalCfm, availableLengthMm) {
  const cfm = Number(totalCfm);
  const mm = Number(availableLengthMm);
  if (!Number.isFinite(cfm) || cfm <= 0) throw new Error("Airflow must be positive.");
  if (!Number.isFinite(mm) || mm <= 0) throw new Error("Available length must be positive.");
  const ft = mm / 304.8;
  return { lengthFt: ft, cfmPerFt: cfm / ft };
}

export function selectLinearSlot(catalog, inputs) {
  const airflowCfm = normalizeAirflowToCfm(inputs.airflow, inputs.airflowUnit || "CFM");
  const loading = calculateCfmPerFt(airflowCfm, inputs.availableLengthMm);

  const rules = catalog.selection_rules || {};
  const mode = inputs.mode || "application";
  const app = (catalog.applications || []).find(a => a.id === inputs.appId) || (catalog.applications || [])[0] || {max_nc:25,max_vk:null};
  const criterion = mode === "rule1"
    ? {minVk:null,maxVk:850,minNc:null,maxNc:25,name:"Rule 1"}
    : mode === "rule2"
      ? {minVk:850,maxVk:2000,minNc:25,maxNc:45,name:"Rule 2"}
      : {minVk:app.min_vk ?? null,maxVk:app.max_vk != null ? Math.min(Number(rules.max_vk_fpm ?? 900), Number(app.max_vk)+Number(rules.vk_tolerance_fpm ?? 50)) : Number(rules.max_vk_fpm ?? 900),minNc:app.min_nc ?? null,maxNc:Number(app.max_nc ?? 25),name:"Application"};
  const ncMax = Number(criterion.maxNc);
  const maxVk = Number(criterion.maxVk);
  const minVk = criterion.minVk == null ? null : Number(criterion.minVk);
  const minNc = criterion.minNc == null ? null : Number(criterion.minNc);
  const preferredVk = Number(inputs.preferredVk ?? rules.preferred_vk_fpm ?? 800);
  const maxSlots = Math.min(Number(inputs.maxSlots ?? rules.max_slots ?? 4), 4);
  const airflowToleranceCfm = Number(rules.airflow_tolerance_cfm ?? 50);
  const loadingMin = Math.max(0, (airflowCfm - airflowToleranceCfm) / loading.lengthFt);
  const loadingMax = (airflowCfm + airflowToleranceCfm) / loading.lengthFt;
  const widPriority = inputs.widPriority || rules.wid_priority || ["3/4","1"];
  const slotPriority = (rules.slot_priority || [1,2,3,4])
    .map(Number)
    .filter(s => Number.isFinite(s) && s <= maxSlots)
    .sort((a,b) => a-b);

  const allEvaluated = [];
  const candidates = [];

  for (let wi = 0; wi < widPriority.length; wi++) {
    const wid = String(widPriority[wi]);
    const widPoints = catalog.performance.filter(p => String(p.wid_in) === wid);
    const cfmPoints = [...new Set(widPoints.map(p => Number(p.cfm_per_ft)))].sort((a,b)=>a-b);
    const acceptedPoints = cfmPoints.filter(x =>
      x >= loadingMin && x <= loadingMax
    );

    for (const cfmPoint of acceptedPoints) {
      for (const slots of slotPriority) {
        const point = widPoints.find(p =>
          Number(p.cfm_per_ft) === cfmPoint && Number(p.slots) === slots
        );
        if (!point) continue;

        const ncPass = Number(point.nc_upper) >= (minNc ?? -Infinity) && Number(point.nc_upper) <= ncMax;
        const vkPass = Number(point.vk_fpm) >= (minVk ?? -Infinity) && Number(point.vk_fpm) <= maxVk;
        const record = {
          ...point,
          wid_in: wid,
          required_cfm_per_ft: loading.cfmPerFt,
          airflow_tolerance_cfm: airflowToleranceCfm,
          cfm_per_ft_delta: cfmPoint - loading.cfmPerFt,
          nc_pass: ncPass,
          vk_pass: vkPass,
          valid: ncPass && vkPass,
          reasons: [
            ...(!ncPass ? [`NC ${point.nc_band} is outside NC ${minNc ?? "-∞"} to ${ncMax}`] : []),
            ...(!vkPass ? [`Vk ${point.vk_fpm} FPM is outside ${minVk ?? 0} to ${maxVk} FPM`] : [])
          ]
        };

        allEvaluated.push(record);
        if (record.valid) candidates.push(record);
      }
    }
  }

  if (!candidates.length) {
    return {
      ok:false,
      airflowCfm,
      lengthFt:loading.lengthFt,
      requiredCfmPerFt:loading.cfmPerFt,
      ncMax,
      maxVk,
      minVk,
      minNc,
      mode,
      criterion:criterion.name,
      preferredVk,
      evaluated:allEvaluated,
      reason:"No valid Linear Slot configuration within the ±50 CFM airflow tolerance, WID priority, NC limit, maximum 4-slot rule, and hard Vk limit."
    };
  }

  // Strict engineering hierarchy:
  // 1) WID priority, 2) minimum slots, 3) closest CFM/ft.
  // If equally close, prefer the point at/above required loading, then lower Vk, then lower NC.
  candidates.sort((a,b) => {
    const aw = widPriority.indexOf(String(a.wid_in));
    const bw = widPriority.indexOf(String(b.wid_in));
    if (aw !== bw) return aw-bw;
    if (a.slots !== b.slots) return a.slots-b.slots;
    const ad = Math.abs(a.cfm_per_ft_delta), bd = Math.abs(b.cfm_per_ft_delta);
    if (ad !== bd) return ad-bd;
    const aAbove = a.cfm_per_ft_delta >= 0, bAbove = b.cfm_per_ft_delta >= 0;
    if (aAbove !== bAbove) return aAbove ? -1 : 1;
    const aPreferred = a.vk_fpm <= preferredVk, bPreferred = b.vk_fpm <= preferredVk;
    if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;
    if (a.vk_fpm !== b.vk_fpm) return a.vk_fpm-b.vk_fpm;
    return a.nc_upper-b.nc_upper;
  });

  return {
    ok:true,
    airflowCfm,
    lengthFt:loading.lengthFt,
    requiredCfmPerFt:loading.cfmPerFt,
    ncMax,
    maxVk,
    minVk,
    minNc,
    mode,
    criterion:criterion.name,
    preferredVk,
    selected:candidates[0],
    evaluated:allEvaluated
  };
}
