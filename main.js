import { Window, requestAnimationFrame, Canvas, Image, DOMMatrix, Audio, Path2D, InputEvent, KeyboardEvent } from "./BunCanvas";


const window = new Window(800,600, "thing", {vsync:true});
// Create and append canvas
const canvas = new Canvas(800,600)
window.append(canvas);

const ctx = canvas.getContext('2d', {pipeline:"batched"});
ctx.font = "20px GoogleSansCode Nerd Font"
window.onresize = (evt)=>{
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    ctx.font = "20px GoogleSansCode Nerd Font"
}

ctx.getImageData(0,0,10,10)
ctx.getImageData(0,0,10,10)
ctx.getImageData(0,0,10,10)
let text = ""
let cursor = 0
/**
 * 
 * @param {InputEvent} param0 
 */
window.oninput = ({data,inputType})=>{
    if (inputType === 'insertText') {
        text = text.substring(0,cursor) + data + text.substring(cursor,text.length);
        cursor++;
    }
	console.log(data,inputType)
    if (inputType === 'insertFromPaste') {
        text += data;
        cursor+= data.length;
    }
    if (inputType === 'insertLineBreak') {
        text = text.substring(0,cursor) + "\n" + text.substring(cursor,text.length);
        cursor++;
    }
    if (inputType === 'deleteContentBackward') {
        text = text.substring(0,cursor-1) + text.substring(cursor,text.length)
        if (cursor > 0) cursor--
        console.log(cursor)
    }
    if (inputType === 'deleteContentForward') text = text.substring(0,cursor) + text.substring(cursor+1,text.length)
}

/**
 * 
 * @param {KeyboardEvent} arg 
 */
window.onkeydown = (arg)=>{
    if (arg.key == "ArrowLeft" && cursor > 0) cursor--
    if (arg.key == "ArrowRight" && cursor < text.length) cursor++
	console.log(arg.key)
}

window.requestAnimationFrame(function(){
    ctx.clearRect(0,0,window.innerWidth, window.innerHeight)
    ctx.fillStyle = "white"
    const metrics = ctx.measureText(text)
    const actualHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const textLBSplit = text.split("\n")
    let itr = 0
    for (const item of textLBSplit) {
        ctx.fillText(item,50,50 + itr*actualHeight)
        itr++;
    }
    window.requestAnimationFrame(this[0])
})