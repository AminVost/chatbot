// Explicit free-endpoint allowlist. Catalog slugs can differ from API IDs.
// All candidate IDs are checked against the authenticated NVIDIA catalog before use.
const rows=[
 ['moonshotai/kimi-k3.1-pro','Kimi K3.1 Pro','vision','Moonshot AI'],
 ['minimaxai/minimax-m3.1-flash','MiniMax M3.1 Flash','vision','MiniMax'],
 ['z-ai/glm-5.3-flash','GLM 5.3 Flash','vision','Z.ai'],
 ['nvidia/nemotron-3-ultra-550b-a55b','Nemotron 3 Ultra 550B A55B','chat','NVIDIA'],
 ['nvidia/nemotron-3.5-super-vl-120b-a12b','Nemotron 3.5 Super VL','vision','NVIDIA'],
 ['nvidia/nemotron-3.5-lightning-30b-a3b','Nemotron 3.5 Lightning','chat','NVIDIA'],
 ['nvidia/nemotron-3.5-bolt-e4b','Nemotron 3.5 Bolt E4B','chat','NVIDIA'],
 ['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning','Nemotron 3 Nano Omni','vision','NVIDIA'],
 ['stepfun-ai/step-5-preview','Step 5 Preview','vision','StepFun'],
 ['thinkingmachines/inkling-2-small','Inkling 2 Small','vision','Thinking Machines'],
 ['thinkingmachines/inkling-2-mini','Inkling 2 Mini','vision','Thinking Machines'],
 ['poolside/laguna-xs-2.1','Laguna XS 2.1','chat','Poolside'],
 ['nvidia/ising-calibration-1.5-31b','Ising Calibration 1.5 31B','vision','NVIDIA'],
 ['nvidia/ising-calibration-1-35b-a3b','Ising Calibration 1 35B A3B','vision','NVIDIA'],
 ['nvidia/llama-3.1-nemotron-safety-guard-8b-v3','Nemotron Safety Guard 8B V3','safety','NVIDIA']
];
export const nvidiaModels=Object.freeze(rows.map(([upstream,name,kind,vendor])=>Object.freeze({id:'nv/'+upstream,upstream,name,kind,vendor,provider:'nvidia',detail:'Free trial · internal testing only'})));
export const isNvidiaId=id=>typeof id==='string'&&id.startsWith('nv/');
export const nvidiaInfo=id=>nvidiaModels.find(m=>m.id===id);
