import { useEffect } from 'react';
import { Settings } from 'lucide-react';
import { lockPageScroll } from '../../utils/scrollLock';
import { MangaMukaiWordmark } from './MangaMukaiWordmark';
import './EmergencyScreen.css';

const maintenanceMessage = 'Estamos en mantenimiento';
const typingStart = 600;
const characterDelay = 60;
const dotsStart = typingStart + maintenanceMessage.length * characterDelay;

export const EmergencyScreen = () => {
  useEffect(() => lockPageScroll(), []);

  return (
    <main role="alert" className="emergency-screen fixed inset-0 z-[1000000] grid place-items-center overflow-auto px-5 py-6 text-center text-white">
      <div className="flex flex-col items-center">
        <MangaMukaiWordmark className="emergency-wordmark text-[clamp(1.875rem,7vw,3.75rem)]" />
        <p className="mt-0.5 font-anta text-[clamp(1rem,2vw,1.375rem)] leading-tight">
          <span className="sr-only">{maintenanceMessage}...</span>
          <span aria-hidden="true">
            {Array.from(maintenanceMessage, (character, index) => (
              <span key={index} className="emergency-character" style={{ animationDelay: `${typingStart + index * characterDelay}ms` }}>
                {character}
              </span>
            ))}
            <span className="whitespace-nowrap">
              {[0, 1, 2].map((index) => (
                <span key={index} className="emergency-dot" style={{ animationDelay: `${dotsStart + index * 130}ms` }}>.</span>
              ))}
            </span>
          </span>
        </p>
        <div aria-hidden="true" className="mt-4 flex items-center drop-shadow-[0_2px_6px_#09061a]">
          <Settings size={40} className="emergency-gear" />
          <Settings size={29} className="emergency-gear emergency-gear-small -ml-1 mt-3" />
        </div>
      </div>
    </main>
  );
};
