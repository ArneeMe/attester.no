'use client'

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, CircularProgress, Paper, Typography } from '@mui/material';
import { authHeader } from '@/lib/nhost';
import { useAuth } from '@/util/auth';
import { useAdminLang } from '@/util/useAdminLang';
import Shell from '@/components/landing/SignedInShell';
import { headerLink } from '@/components/landing/SiteHeader';
import type { Strings } from '@/strings';

export function Tile({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <Paper variant="outlined" sx={{ p: 2, minWidth: 150, flex: '1 1 150px' }}>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Typography variant="h5">{value}</Typography>
        </Paper>
    );
}

type Render<T> = (data: T, ctx: { strings: Strings; lang: string }) => React.ReactNode;

export default function PlatformPage<T>({ path, title, intro, other, children }: {
    path: string;
    title: (s: Strings) => string;
    intro: (s: Strings) => string;
    other: { href: string; label: (s: Strings) => string };
    children: Render<T>;
}) {
    const user = useAuth();
    const router = useRouter();
    const { lang, setLang, strings } = useAdminLang();
    const p = strings.admin.platform.pages;
    const [data, setData] = useState<T | null>(null);
    const [state, setState] = useState<'loading' | 'ok' | 'forbidden' | 'expired' | 'error'>('loading');

    useEffect(() => {
        if (user === null) router.replace('/login');
        if (!user) return;
        (async () => {
            try {
                const res = await fetch(path, { headers: authHeader() });
                if (res.status === 401) return setState('expired');
                if (res.status === 403) return setState('forbidden');
                if (!res.ok) return setState('error');
                setData(await res.json());
                setState('ok');
            } catch {
                setState('error');
            }
        })();
    }, [user, router, path]);

    return (
        <Shell
            right={
                <Box sx={{ display: 'flex', gap: 2 }}>
                    <Box component={Link} href="/admin" sx={headerLink}>{p.back}</Box>
                    <Box component={Link} href={other.href} sx={headerLink}>{other.label(strings)}</Box>
                    <Box component="button" type="button" onClick={() => setLang(lang === 'no' ? 'en' : 'no')} sx={headerLink}>
                        {lang === 'no' ? 'EN' : 'NO'}
                    </Box>
                </Box>
            }
        >
            <Typography variant="h4" gutterBottom>{title(strings)}</Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>{intro(strings)}</Typography>

            {state === 'loading' && <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}><CircularProgress /></Box>}
            {state === 'forbidden' && <Typography>{strings.admin.platform.forbiddenBody}</Typography>}
            {state === 'expired' && <Typography>{strings.admin.session.expiredBody}</Typography>}
            {state === 'error' && <Typography color="error">{p.loadError}</Typography>}
            {data && children(data, { strings, lang })}
        </Shell>
    );
}
