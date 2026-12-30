export const DL_UPSTREAM='deepseek/deepseek-v4.1-flash-1214';
export const DL_ID='dl/'+DL_UPSTREAM;
export const isDlId=id=>typeof id==='string'&&id.startsWith('dl/');
export const dlInfo=id=>id===DL_ID?{id,name:'DeepSeek V4.1 Flash 1214',kind:'chat',vendor:'DeepSeek',provider:'dl',detail:'dl.new · Free · Personal admin only'}:null;
