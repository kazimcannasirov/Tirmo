import { useEffect, useState } from 'react';
import { fetchSalonBookingStatus } from '../services/bookingApi';

export function useSalonBookingStatus(salonId: string, enabled: boolean) {
  const [status, setStatus] = useState<{ salonId: string; accepting: boolean | null }>();
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void fetchSalonBookingStatus(salonId).then(accepting => {
      if (current) setStatus({ salonId, accepting });
    });
    return () => { current = false; };
  }, [enabled, salonId]);
  return enabled && status?.salonId === salonId ? status.accepting : null;
}
