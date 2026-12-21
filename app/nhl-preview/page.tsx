import {notFound} from 'next/navigation';
import SportHome from '@/components/SportHome';
export default function Preview(){
 if(process.env.NODE_ENV!== 'development' && process.env.VERCEL_ENV!=='preview')notFound();
 return <SportHome preview leagues={[]} />;
}
