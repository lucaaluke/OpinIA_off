import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';

if (typeof window !== 'undefined') {
    gsap.registerPlugin(Flip, MorphSVGPlugin, SplitText, CustomEase);
}

export { gsap, Flip, MorphSVGPlugin, SplitText, CustomEase };
