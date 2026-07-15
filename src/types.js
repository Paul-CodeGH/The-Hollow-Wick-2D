/**
 * This module centralizes the public domain shapes used by the runtime.
 * Types are declared with JSDoc so the browser remains dependency-free.
 *
 * @typedef {'playing'|'paused'|'choice'|'dead'|'victory'} GameMode
 * @typedef {'start'|'combat'|'boss'|'treasure'|'shop'|'elite'|'healing'|'secret'} RoomType
 * @typedef {{x:number,y:number}} Point
 * @typedef {{x:number,y:number,width:number,height:number}} Rectangle
 * @typedef {{up:boolean,down:boolean,left:boolean,right:boolean,firing:boolean,aimX:number,aimY:number}} InputSnapshot
 * @typedef {{id:string,x:number,y:number,type:RoomType,cleared:boolean,visited:boolean,path:number,doors:Record<string,string>,claimed?:boolean,shopOffers?:string[],shopBought?:string[]}} RoomState
 * @typedef {{type:string,payload?:unknown}} GameEvent
 * @typedef {{volume:number,shake:number,reducedFlash:boolean}} Settings
 * @typedef {{v:1,generatorVersion?:2,seed:number,floor:number,roomId:string,time:number,kills:number,rng:number,player:Record<string,unknown>,rooms:Array<Record<string,unknown>>}} SaveDataV1
 */

export {};
