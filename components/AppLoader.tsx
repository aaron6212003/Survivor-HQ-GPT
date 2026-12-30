export default function AppLoader({compact=false}:{compact?:boolean}){
 return <div className="sport-loader" data-compact={compact} role="status" aria-label="Loading">
   <svg aria-hidden="true" viewBox="0 0 180 84" fill="none" stroke="currentColor" strokeWidth="2">
     <g opacity=".36">
       <path className="gridiron" d="M30 12v60m120-60v60M60 20v44m60-44v44M90 8v68" strokeDasharray="5 5"/>
       <g className="ice"><circle cx="90" cy="42" r="29"/><path d="M90 4v76M35 14v56m110-56v56"/></g>
     </g>
     <g className="play">
       <path d="M64 42H32m35-7H48m19 14H52" strokeLinecap="round" opacity=".6"/>
       <g className="gridiron ball">
         <path d="M70 42Q90 14 110 42Q90 70 70 42Z" fill="currentColor"/>
         <path d="M81 42h18m-14-4v8m5-8v8m5-8v8" stroke="var(--pitch)" strokeLinecap="round"/>
       </g>
       <g className="ice">
         <path d="M72 37v10a18 6 0 0 0 36 0V37" fill="currentColor"/>
         <ellipse cx="90" cy="37" rx="18" ry="6" fill="var(--pitch)"/>
       </g>
     </g>
   </svg>
 </div>
}
