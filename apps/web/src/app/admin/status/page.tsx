'use client'

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { authHeader } from '@/lib/nhost';
import { useAuth } from '@/util/auth';
import { useAdminLang } from '@/util/useAdminLang';
import PlatformErrors from '../PlatformErrors';
import Shell from '@/components/landing/SignedInShell';
import { headerLink } from '@/components/landing/SiteHeader';

type Stats = {
    totals: { organizations: number; members: number; templates: number; certificates: number; pending: number };
    weeks: Array<{ week: string; certificates: number }>;
    organizations: Array<{ slug: string; name: string; certificates: number; pending: number; lastIssued: string | null }>;
    queues: { notices: number; deliveries: Record<string, number> };
    users: { total: number; active7: number; active30: number; sessions: number } | null;
    process: { startedAt: string; memoryMb: number };
    traffic: Array<{ route: string; requests: number; clientErrors: number; serverErrors: number; avgMs: number }>;
};

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <Paper variant="outlined" sx={{ p: 2, minWidth: 150, flex: '1 1 150px' }}>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Typography variant="h5">{value}</Typography>
        </Paper>
    );
}

const StatusPage: React.FC = () => {
    const user = useAuth();
    const router = useRouter();
    const { lang, setLang, strings } = useAdminLang();
    const s = strings.admin.platform.status;
    const [stats, setStats] = useState<Stats | null>(null);
    const [state, setState] = useState<'loading' | 'ok' | 'forbidden' | 'expired' | 'error'>('loading');

    useEffect(() => {
        if (user === null) router.replace('/login');
        if (!user) return;
        (async () => {
            try {
                const res = await fetch('/api/v1/admin/stats', { headers: authHeader() });
                if (res.status === 401) return setState('expired');
                if (res.status === 403) return setState('forbidden');
                if (!res.ok) return setState('error');
                setStats(await res.json());
                setState('ok');
            } catch {
                setState('error');
            }
        })();
    }, [user, router]);

    const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nb-NO') : '–');

    return (
        <Shell
            right={
                <Box sx={{ display: 'flex', gap: 2 }}>
                    <Box component={Link} href="/admin" sx={headerLink}>{s.back}</Box>
                    <Box component="button" type="button" onClick={() => setLang(lang === 'no' ? 'en' : 'no')} sx={headerLink}>
                        {lang === 'no' ? 'EN' : 'NO'}
                    </Box>
                </Box>
            }
        >
            <Typography variant="h4" gutterBottom>{s.title}</Typography>

            {state === 'loading' && <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}><CircularProgress /></Box>}
            {state === 'forbidden' && <Typography>{strings.admin.platform.forbiddenBody}</Typography>}
            {state === 'expired' && <Typography>{strings.admin.session.expiredBody}</Typography>}
            {state === 'error' && <Typography color="error">{s.loadError}</Typography>}

            {stats && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                        <Tile label={s.organizations} value={stats.totals.organizations} />
                        <Tile label={s.members} value={stats.totals.members} />
                        <Tile label={s.templates} value={stats.totals.templates} />
                        <Tile label={s.certificates} value={stats.totals.certificates} />
                        <Tile label={s.pending} value={stats.totals.pending} />
                    </Box>

                    <Box>
                        <Typography variant="h6" gutterBottom>{s.usersTitle}</Typography>
                        {stats.users ? (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                                <Tile label={s.usersTotal} value={stats.users.total} />
                                <Tile label={s.active7} value={stats.users.active7} />
                                <Tile label={s.active30} value={stats.users.active30} />
                                <Tile label={s.sessions} value={stats.users.sessions} />
                            </Box>
                        ) : (
                            <Typography color="text.secondary">{s.usersUnavailable}</Typography>
                        )}
                    </Box>

                    <Box>
                        <Typography variant="h6" gutterBottom>{s.weeksTitle}</Typography>
                        <Table size="small" sx={{ maxWidth: 360 }}>
                            <TableHead>
                                <TableRow><TableCell>{s.week}</TableCell><TableCell align="right">{s.issued}</TableCell></TableRow>
                            </TableHead>
                            <TableBody>
                                {[...stats.weeks].reverse().map((w) => (
                                    <TableRow key={w.week}><TableCell>{date(w.week)}</TableCell><TableCell align="right">{w.certificates}</TableCell></TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>

                    <Box>
                        <Typography variant="h6" gutterBottom>{s.orgsTitle}</Typography>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>{s.organization}</TableCell>
                                    <TableCell align="right">{s.issued12}</TableCell>
                                    <TableCell align="right">{s.pending}</TableCell>
                                    <TableCell>{s.lastIssued}</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {stats.organizations.map((o) => (
                                    <TableRow key={o.slug}>
                                        <TableCell>{o.name} <Box component="span" sx={{ color: 'text.secondary' }}>/{o.slug}</Box></TableCell>
                                        <TableCell align="right">{o.certificates}</TableCell>
                                        <TableCell align="right">{o.pending}</TableCell>
                                        <TableCell>{date(o.lastIssued)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>

                    <Box>
                        <Typography variant="h6" gutterBottom>{s.trafficTitle}</Typography>
                        {stats.traffic.length ? (
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>{s.route}</TableCell>
                                        <TableCell align="right">{s.requests}</TableCell>
                                        <TableCell align="right">{s.clientErrors}</TableCell>
                                        <TableCell align="right">{s.serverErrors}</TableCell>
                                        <TableCell align="right">{s.avgMs}</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {stats.traffic.map((t) => (
                                        <TableRow key={t.route}>
                                            <TableCell sx={{ fontFamily: 'monospace' }}>{t.route}</TableCell>
                                            <TableCell align="right">{t.requests}</TableCell>
                                            <TableCell align="right">{t.clientErrors}</TableCell>
                                            <TableCell align="right">{t.serverErrors}</TableCell>
                                            <TableCell align="right">{t.avgMs}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <Typography color="text.secondary">{s.trafficEmpty}</Typography>
                        )}
                    </Box>

                    <Box>
                        <Typography variant="h6" gutterBottom>{s.systemTitle}</Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                            <Tile label={s.notices} value={stats.queues.notices} />
                            {Object.entries(stats.queues.deliveries).map(([status, n]) => (
                                <Tile key={status} label={s.delivery(status)} value={n} />
                            ))}
                            <Tile label={s.startedAt} value={new Date(stats.process.startedAt).toLocaleString(lang === 'en' ? 'en-GB' : 'nb-NO')} />
                            <Tile label={s.memory} value={`${stats.process.memoryMb} MB`} />
                        </Box>
                    </Box>
                </Box>
            )}

            {state === 'ok' && <Box sx={{ mt: 4 }}><PlatformErrors strings={strings} lang={lang} /></Box>}
        </Shell>
    );
};

export default StatusPage;
