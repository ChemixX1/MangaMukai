<?php
/**
 * Plugin Name: MangaMukai Original Images
 * Description: Resolves the uploaded files used by manga covers and the chapter reader.
 */

if (!defined('ABSPATH')) exit;

function mm_original_attachment_url(int $id): string
{
    if ($id <= 0) return '';
    return (string) (wp_get_original_image_url($id) ?: wp_get_attachment_url($id));
}

function mm_original_upload_url(string $url): string
{
    $url = html_entity_decode(trim($url), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    // Sólo reinterpretamos variantes cuyo adjunto puede verificarse en WordPress.
    if (strpbrk($url, '?#') !== false || !preg_match('/(?:-\d+x\d+|-scaled)(?=\.[^\/.]+$)/i', $url)) return $url;

    $uploads = wp_get_upload_dir();
    $base_url = trailingslashit($uploads['baseurl']);
    $canonical = set_url_scheme($url, 'https');
    if (strpos($canonical, set_url_scheme($base_url, 'https')) !== 0) return $url;

    $scheme = wp_parse_url($base_url, PHP_URL_SCHEME);
    $id = attachment_url_to_postid(set_url_scheme($url, $scheme));
    if ($id) return mm_original_attachment_url($id) ?: $url;

    if (!preg_match('/^(.*)-\d+x\d+(\.[^\/.]+)$/i', $url, $match)) return $url;
    $file = wp_basename(rawurldecode($url));
    foreach ([$match[1] . $match[2], $match[1] . '-scaled' . $match[2]] as $candidate) {
        $id = attachment_url_to_postid(set_url_scheme($candidate, $scheme));
        if (!$id) continue;
        $meta = wp_get_attachment_metadata($id);
        foreach (($meta['sizes'] ?? []) as $size) {
            if (($size['file'] ?? '') === $file) return mm_original_attachment_url($id) ?: $url;
        }
    }
    return $url;
}

function mm_manga_original_cover($custom, int $featured_id): string
{
    $cover = is_numeric($custom)
        ? mm_original_attachment_url((int) $custom)
        : ((is_string($custom) && trim($custom) !== '') ? mm_original_upload_url($custom) : '');
    return $cover ?: mm_original_attachment_url($featured_id);
}

function mm_parse_chapter_image_urls(string $html): array
{
    preg_match_all('/<img\b[^>]*>/i', $html, $tags);
    $urls = [];
    foreach ($tags[0] as $tag) {
        preg_match_all('/\s(data-srcset|srcset|data-src|src)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))/i', $tag, $matches, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL);
        $attributes = [];
        foreach ($matches as $match) {
            $attributes[strtolower($match[1])] = $match[2] ?? $match[3] ?? $match[4] ?? '';
        }
        $best = '';
        $score = 0;
        foreach (['data-srcset', 'srcset'] as $name) {
            preg_match_all('/(?:^|,\s*)(\S+)\s+(\d+(?:\.\d+)?)[wx](?=\s*(?:,|$))/i', trim($attributes[$name] ?? ''), $candidates, PREG_SET_ORDER);
            foreach ($candidates as $candidate) {
                if ((float) $candidate[2] > $score && preg_match('~^https?://~i', $candidate[1])) {
                    $best = $candidate[1];
                    $score = (float) $candidate[2];
                }
            }
            if ($best !== '') break;
        }
        foreach ([$best, $attributes['data-src'] ?? '', $attributes['src'] ?? ''] as $source) {
            if (!preg_match('~^https?://~i', trim($source))) continue;
            $url = mm_original_upload_url($source);
            if (filter_var($url, FILTER_VALIDATE_URL)) {
                $urls[] = $url;
                break;
            }
        }
    }

    if (!$urls && !$tags[0]) {
        preg_match_all('/\bsrc=["\'](https?:\/\/[^"\']+\.(?:jpe?g|png|webp|gif|avif)(?:\?[^"\']*)?)["\']/i', $html, $fallback);
        $urls = array_map('mm_original_upload_url', $fallback[1]);
        $urls = array_filter($urls, static fn($url) => filter_var($url, FILTER_VALIDATE_URL));
    }
    return $urls;
}

function mm_chapter_original_images(WP_Post $post): array
{
    $attachments = get_posts([
        'post_type'      => 'attachment',
        'post_mime_type' => 'image',
        'post_parent'    => $post->ID,
        'posts_per_page' => -1,
        'orderby'        => 'menu_order date',
        'order'          => 'ASC',
    ]);

    $urls = array_filter(array_map(static fn($attachment) => mm_original_attachment_url((int) $attachment->ID), $attachments));
    if (!$urls && !empty($post->post_content)) {
        $urls = mm_parse_chapter_image_urls($post->post_content);
        if (!$urls) {
            $GLOBALS['post'] = $post;
            setup_postdata($post);
            try {
                $urls = mm_parse_chapter_image_urls(do_shortcode($post->post_content));
            } finally {
                wp_reset_postdata();
            }
        }
    }
    return array_values(array_unique($urls));
}
