// Specialist free endpoints are not interchangeable with chat completions.
const q={state:'A report has been drafted but has not been reviewed.',questions:{ready:{type:'noul',instructions:'Is the report ready for release?',criteria:{true:'Reviewed and approved',false:'Not reviewed or approved'}}}};
const tabular={task:{kind:'classification',target:{column_name:'label',dtype:'string',classes:['no','yes'],positive_class:'yes'}},schema:{instance_table:{columns:{id:{dtype:'string',stype:'ID'},value:{dtype:'int64',stype:'numerical'},label:{dtype:'string',stype:'categorical'}},primary_key:'id'},related_tables:{},relationships:[]},context:{instance_table:{format:'arrays',columns:['id','value','label'],rows:[['a',1,'no'],['b',10,'yes'],['c',2,'no'],['d',11,'yes']]},related_tables:{}},predict:{instance_table:{format:'arrays',columns:['id','value'],rows:[['e',9]]},related_tables:{}},output:{fields:['prediction','probabilities']}};
export const nvidiaTools=Object.freeze([
 {id:'decision',name:'Nemotron 3.5 Decision 8B',description:'Classification, routing and scoring',docs:'https://build.nvidia.com/nvidia/nemotron-3.5-decision-8b',example:q},
 {id:'perplexity',name:'Perplexity Decider v1.3',description:'Structured decisions and probabilities',docs:'https://build.nvidia.com/perplexity-ai/pplx-decider-v1-3',example:q},
 {id:'pii',name:'GLiNER2 PII',description:'Detect synthetic personal data in text',docs:'https://build.nvidia.com/fastino/gliner2-pii',example:{text:'Example only: jane@example.com',threshold:0.3}},
 {id:'translate',name:'Riva Translate 4B Instruct V2',description:'Translation with explicit source and target language codes',docs:'https://build.nvidia.com/nvidia/riva-translate-4b-instruct-v2',example:{languagePair:'en-zh-cn',text:'Good morning. Welcome to the research lab.'}},
 {id:'tabular',name:'Kumo Tabular',description:'Classification or regression over structured tables',docs:'https://build.nvidia.com/nvidia/kumo-tabular',example:tabular},
 {id:'relational',name:'Kumo Relational',description:'Prediction over related tables; use the official sample schema',docs:'https://build.nvidia.com/nvidia/kumo-relational',example:{task:{kind:'binary_classification',target:{column_name:'label',dtype:'bool',classes:['false','true'],positive_class:'true'},entity_table_names:['accounts'],anchor_time_column:'anchor_time'},schema:{instance_table:{columns:{instance_id:{dtype:'int64',stype:'ID'},anchor_time:{dtype:'timestamp[us]',stype:'timestamp'},account_id:{dtype:'int64',stype:'ID'},label:{dtype:'bool',stype:'categorical'}},primary_key:'instance_id'},related_tables:{},relationships:[]},context:{instance_table:{format:'arrays',columns:['instance_id','anchor_time','account_id','label'],rows:[]},related_tables:{}},predict:{instance_table:{format:'arrays',columns:['instance_id','anchor_time','account_id'],rows:[]},related_tables:{}},output:{fields:['prediction','probabilities']}}}
]);
export const nvidiaDeferred=Object.freeze([
 {name:'Cosmos3 Nano',reason:'Media generation and large/asynchronous outputs',docs:'https://build.nvidia.com/nvidia/cosmos3-nano'},
 {name:'3D Body Pose',reason:'gRPC and video upload',docs:'https://build.nvidia.com/nvidia/body-pose/api'},
 {name:'Synthetic Video Detector',reason:'gRPC and separate access approval',docs:'https://build.nvidia.com/nvidia/synthetic-video-detector/api'},
 {name:'Active Speaker Detection',reason:'gRPC and multiple media inputs',docs:'https://build.nvidia.com/nvidia/active-speaker-detection/api'},
 {name:'Studio Voice',reason:'gRPC PCM/WAV processing',docs:'https://build.nvidia.com/nvidia/studiovoice/api'},
 {name:'Background Noise Removal',reason:'gRPC PCM/WAV processing',docs:'https://build.nvidia.com/nvidia/bnr/api'},
 {name:'RFD4 Proteina',reason:'Long-running specialized scientific inference',docs:'https://build.nvidia.com/ipd/rfd4-proteina'}
]);
