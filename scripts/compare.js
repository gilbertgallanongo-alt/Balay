import {money as weak} from '../ai-slop/money.js';
import {money as engineered} from '../src/validation.js';
for(const [name,fn] of [['Illustrative baseline',weak],['Engineered',engineered]]){
 let pass=0;for(const [input,expected] of [[2500,'2500.00'],[0,null],[-1,null],[1.234,null],[0.01,'0.01']]){let result;try{result=fn(input)}catch{result=null}if(result===expected)pass++;}console.log(`${name}: ${pass}/5 cases passed`);
}
