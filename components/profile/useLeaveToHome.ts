// Tillbaka till Hem när kontot försvinner (brief 148): Logga ut och Radera
// konto/Radera mina data. Arbetet körs medan panelen ligger kvar; misslyckas det
// kastas felet och ingenting stängs. Lyckas det stängs skärmarna ovanpå
// flikarna och Hem väljs medan panelen täcker, sedan stängs panelen och
// `then` visar snackbaren eller dialogrutan över Hem.
import { useRouter } from 'expo-router';
import { motion } from '../../theme';
import { usePanel } from './panelContext';

export function useLeaveToHome() {
  const router = useRouter();
  const panel = usePanel();
  return async <T>(work: () => Promise<T>, then: (result: T) => void): Promise<void> => {
    const result = await work();
    // Går tillbaka till (tabs) om något ligger ovanpå, och väljer fliken Hem.
    // Skärmarna ovanpå animeras alltid ut i BlankStack, och biblioteket säger inte
    // när det är klart: panelen ligger kvar tills de hunnit försvinna bakom den.
    const covered = router.canDismiss();
    router.dismissTo('/');
    if (covered) await new Promise((resolve) => setTimeout(resolve, motion.duration.slow));
    panel.leave(() => then(result));
  };
}
