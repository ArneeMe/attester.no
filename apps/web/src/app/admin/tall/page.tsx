'use client'

import React from 'react';
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import PlatformPage, { Tile } from '../PlatformPage';

type Metrics = {
    totals: { organizations: number; members: number; templates: number; certificates: number; pending: number };
    weeks: Array<{ week: string; certificates: number }>;
    organizations: Array<{ slug: string; name: string; certificates: number; pending: number; lastIssued: string | null }>;
    users: { total: number; active7: number; active30: number; sessions: number } | null;
};

export default function MetricsPage() {
    return (
        <PlatformPage<Metrics>
            path="/api/v1/admin/metrics"
            title={(s) => s.admin.platform.metrics.title}
            intro={(s) => s.admin.platform.metrics.intro}
            other={{ href: '/admin/drift', label: (s) => s.admin.platform.pages.opsLink }}
        >
            {(stats, { strings, lang }) => {
                const s = strings.admin.platform.metrics;
                const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nb-NO') : '–');
                return (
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
                    </Box>
                );
            }}
        </PlatformPage>
    );
}
