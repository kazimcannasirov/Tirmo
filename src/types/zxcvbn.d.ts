declare module 'zxcvbn' {
 export default function zxcvbn(password:string, userInputs?:string[]): {score:0|1|2|3|4};
}
