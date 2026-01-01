import { useEffect } from 'react';

/**
 * Hook to synchronize auth tokens from server session to localStorage
 * This allows client-side API calls to access the token
 */
export function useAuthToken(accessToken?: string, refreshToken?: string) {
    useEffect(() => {
        if (accessToken) {
            localStorage.setItem('accessToken', accessToken);
        }
        if (refreshToken) {
            localStorage.setItem('refreshToken', refreshToken);
        }
    }, [accessToken, refreshToken]);
}
