#include <gtk/gtk.h>
#include <glib/gstdio.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

typedef struct {
    GtkWidget *window;
    GtkWidget *status_label;
    GtkWidget *percent_label;
    GtkWidget *progress_bar;
    GtkWidget *action_row;
    GtkWidget *footer_label;
    GtkWidget *finish_button;
    gboolean is_uninstall;
    gboolean finished;
    gboolean failed;
    gdouble progress;
    gboolean pulse_mode;
    guint timer_id;
    char *resource_dir;
    gint64 payload_bytes;
} InstallerState;

static const char *kInstallDir = "/opt/Vault Toss";

static const char *kCssStyle =
    "window {"
    "  background-color: transparent;"
    "  font-family: 'Inter', sans-serif;"
    "}"
    ".shell {"
    "  background: linear-gradient(135deg, #142233 0%, #0C1520 52%, #060A10 100%);"
    "  border-radius: 16px;"
    "  border: 1px solid rgba(244, 200, 78, 0.28);"
    "  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.58);"
    "  padding: 28px 34px 26px 34px;"
    "}"
    ".emblem-box {"
    "  background: linear-gradient(135deg, #283546 0%, #141C27 100%);"
    "  border-radius: 12px;"
    "  border: 1px solid rgba(244, 200, 78, 0.35);"
    "}"
    ".title-label {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 25px;"
    "  font-weight: 700;"
    "  color: #F4F7FA;"
    "}"
    ".location-label {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 12px;"
    "  font-weight: 400;"
    "  color: #8A9BB0;"
    "}"
    ".status-label {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 13.5px;"
    "  font-weight: 500;"
    "  color: #DCE4EE;"
    "}"
    ".percent-label {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 12.5px;"
    "  font-weight: 600;"
    "  color: #F4C84E;"
    "}"
    ".footer-label {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 11.5px;"
    "  color: #8294AA;"
    "}"
    "progressbar trough {"
    "  min-height: 7px;"
    "  border-radius: 4px;"
    "  background-color: #1A2634;"
    "  border: none;"
    "}"
    "progressbar progress {"
    "  min-height: 7px;"
    "  border-radius: 4px;"
    "  background: linear-gradient(90deg, #FFF2B2 0%, #F4C84E 52%, #D8961C 100%);"
    "  border: none;"
    "  box-shadow: 0 0 10px rgba(244, 200, 78, 0.45);"
    "}"
    ".finish-btn {"
    "  font-family: 'Inter', sans-serif;"
    "  font-size: 13.5px;"
    "  font-weight: 600;"
    "  color: #0B1118;"
    "  background: linear-gradient(135deg, #FFF0A8 0%, #F2C242 55%, #D19019 100%);"
    "  border: none;"
    "  border-radius: 8px;"
    "  padding: 9px 28px;"
    "  box-shadow: none;"
    "}"
    ".finish-btn:hover {"
    "  background: linear-gradient(135deg, #FFF6C4 0%, #F9CE59 55%, #DEA024 100%);"
    "}";

static gboolean on_button_press(GtkWidget *widget, GdkEventButton *event, gpointer user_data) {
    (void)user_data;
    if (event->button == 1 && event->type == GDK_BUTTON_PRESS) {
        gtk_window_begin_move_drag(
            GTK_WINDOW(widget),
            event->button,
            (gint)event->x_root,
            (gint)event->y_root,
            event->time
        );
        return TRUE;
    }
    return FALSE;
}

static gboolean on_draw_emblem(GtkWidget *widget, cairo_t *cr, gpointer user_data) {
    (void)widget;
    (void)user_data;

    cairo_pattern_t *grad = cairo_pattern_create_linear(8, 8, 36, 36);
    cairo_pattern_add_color_stop_rgb(grad, 0.0, 1.0, 0.949, 0.698);
    cairo_pattern_add_color_stop_rgb(grad, 0.52, 0.957, 0.784, 0.306);
    cairo_pattern_add_color_stop_rgb(grad, 1.0, 0.847, 0.588, 0.110);

    cairo_set_source(cr, grad);
    cairo_set_line_width(cr, 2.0);
    cairo_arc(cr, 22.0, 22.0, 10.0, 0.0, 2.0 * G_PI);
    cairo_stroke(cr);

    cairo_move_to(cr, 22.0, 16.5);
    cairo_line_to(cr, 26.2, 22.0);
    cairo_line_to(cr, 22.0, 27.5);
    cairo_line_to(cr, 17.8, 22.0);
    cairo_close_path(cr);
    cairo_fill(cr);

    cairo_pattern_destroy(grad);
    return FALSE;
}

static gint64 compute_dir_bytes(const char *path) {
    GDir *dir = g_dir_open(path, 0, NULL);
    if (!dir) return 0;

    gint64 total = 0;
    const char *name;
    while ((name = g_dir_read_name(dir)) != NULL) {
        char *child = g_build_filename(path, name, NULL);
        GStatBuf st;
        if (g_lstat(child, &st) == 0) {
            if (S_ISDIR(st.st_mode)) {
                total += compute_dir_bytes(child);
            } else if (S_ISREG(st.st_mode)) {
                total += (gint64)st.st_size;
            }
        }
        g_free(child);
    }
    g_dir_close(dir);
    return total;
}

static void show_finished_ui(InstallerState *state, gboolean success) {
    state->finished = TRUE;
    state->failed = !success;
    state->pulse_mode = FALSE;

    if (state->timer_id != 0) {
        g_source_remove(state->timer_id);
        state->timer_id = 0;
    }

    if (success) {
        gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(state->progress_bar), 1.0);
        gtk_label_set_text(GTK_LABEL(state->percent_label), "100%");
        if (state->is_uninstall) {
            gtk_label_set_text(GTK_LABEL(state->status_label), "Vault Toss has been uninstalled");
            gtk_label_set_text(GTK_LABEL(state->footer_label), "Removed cleanly from /opt/Vault Toss.");
        } else {
            gtk_label_set_text(GTK_LABEL(state->status_label), "Vault Toss is installed");
            gtk_label_set_text(GTK_LABEL(state->footer_label), "Installed permanently to /opt/Vault Toss.");
        }
        gtk_button_set_label(GTK_BUTTON(state->finish_button), "Finish");
    } else {
        gtk_label_set_text(
            GTK_LABEL(state->status_label),
            state->is_uninstall
                ? "Unable to complete uninstall. Please try again."
                : "Unable to complete install. Please try again."
        );
        gtk_label_set_text(GTK_LABEL(state->percent_label), "");
        gtk_label_set_text(GTK_LABEL(state->footer_label), "Administrator permission may be required.");
        gtk_button_set_label(GTK_BUTTON(state->finish_button), "Close");
    }

    gtk_widget_show_all(state->action_row);
    gtk_widget_grab_focus(state->finish_button);
}

static void on_child_done(GPid pid, gint status, gpointer user_data) {
    InstallerState *state = (InstallerState *)user_data;
    g_spawn_close_pid(pid);
    gboolean ok = g_spawn_check_wait_status(status, NULL);
    show_finished_ui(state, ok);
}

static gboolean on_progress_tick(gpointer user_data) {
    InstallerState *state = (InstallerState *)user_data;
    if (state->finished) {
        state->timer_id = 0;
        return G_SOURCE_REMOVE;
    }

    if (state->is_uninstall || state->payload_bytes <= 0) {
        gtk_progress_bar_pulse(GTK_PROGRESS_BAR(state->progress_bar));
        return G_SOURCE_CONTINUE;
    }

    /* Count bytes silently to drive the yellow progress line without showing filenames. */
    gint64 installed_bytes = compute_dir_bytes(kInstallDir);
    double estimated_total = (double)state->payload_bytes * 2.1;
    double ratio = (double)installed_bytes / estimated_total;

    if (ratio < 0.04) {
        gtk_progress_bar_pulse(GTK_PROGRESS_BAR(state->progress_bar));
        gtk_label_set_text(GTK_LABEL(state->percent_label), "0%");
    } else {
        if (ratio > 0.96) ratio = 0.96;
        if (ratio > state->progress) state->progress = ratio;
        gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(state->progress_bar), state->progress);
        char buf[16];
        g_snprintf(buf, sizeof(buf), "%d%%", (int)round(state->progress * 100.0));
        gtk_label_set_text(GTK_LABEL(state->percent_label), buf);
    }

    return G_SOURCE_CONTINUE;
}

static void start_helper_process(InstallerState *state) {
    char *helper_path = g_build_filename(state->resource_dir, "install-helper.sh", NULL);
    char *payload_path = g_build_filename(state->resource_dir, "vault-toss.tar.gz", NULL);
    char *icon_path = g_build_filename(state->resource_dir, "vault-toss.png", NULL);

    if (!state->is_uninstall) {
        GStatBuf st;
        if (g_stat(payload_path, &st) == 0) {
            state->payload_bytes = (gint64)st.st_size;
        }
    }

    gboolean need_pkexec = (geteuid() != 0);
    gboolean has_pkexec = need_pkexec && (g_find_program_in_path("pkexec") != NULL);

    char *argv_buf[8];
    int argc = 0;

    if (has_pkexec) {
        argv_buf[argc++] = (char *)"pkexec";
    }
    argv_buf[argc++] = helper_path;
    if (state->is_uninstall) {
        argv_buf[argc++] = (char *)"uninstall";
    } else {
        argv_buf[argc++] = (char *)"install";
        argv_buf[argc++] = payload_path;
        argv_buf[argc++] = icon_path;
    }
    argv_buf[argc] = NULL;

    GPid pid = 0;
    GError *err = NULL;
    gboolean started = g_spawn_async(
        NULL,
        argv_buf,
        NULL,
        G_SPAWN_SEARCH_PATH | G_SPAWN_DO_NOT_REAP_CHILD |
            G_SPAWN_STDOUT_TO_DEV_NULL | G_SPAWN_STDERR_TO_DEV_NULL,
        NULL,
        NULL,
        &pid,
        &err
    );

    if (!started) {
        if (err) g_error_free(err);
        g_free(helper_path);
        g_free(payload_path);
        g_free(icon_path);
        show_finished_ui(state, FALSE);
        return;
    }

    g_free(helper_path);
    g_free(payload_path);
    g_free(icon_path);

    g_child_watch_add(pid, on_child_done, state);
    state->timer_id = g_timeout_add(120, on_progress_tick, state);
}

static void on_finish_clicked(GtkButton *button, gpointer user_data) {
    (void)button;
    (void)user_data;
    gtk_main_quit();
}

static gboolean on_start_idle(gpointer user_data) {
    InstallerState *state = (InstallerState *)user_data;
    start_helper_process(state);
    return G_SOURCE_REMOVE;
}

int main(int argc, char **argv) {
    gtk_init(&argc, &argv);

    InstallerState state;
    memset(&state, 0, sizeof(state));

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--uninstall") == 0) {
            state.is_uninstall = TRUE;
        }
    }

    char *self_path = g_file_read_link("/proc/self/exe", NULL);
    if (self_path) {
        state.resource_dir = g_path_get_dirname(self_path);
        g_free(self_path);
    } else {
        state.resource_dir = g_get_current_dir();
    }

    GtkCssProvider *provider = gtk_css_provider_new();
    gtk_css_provider_load_from_data(provider, kCssStyle, -1, NULL);
    gtk_style_context_add_provider_for_screen(
        gdk_screen_get_default(),
        GTK_STYLE_PROVIDER(provider),
        GTK_STYLE_PROVIDER_PRIORITY_APPLICATION
    );
    g_object_unref(provider);

    GtkWidget *window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    state.window = window;
    gtk_window_set_title(GTK_WINDOW(window), "Vault Toss");
    gtk_window_set_default_size(GTK_WINDOW(window), 520, 278);
    gtk_window_set_resizable(GTK_WINDOW(window), FALSE);
    gtk_window_set_decorated(GTK_WINDOW(window), FALSE);
    gtk_window_set_position(GTK_WINDOW(window), GTK_WIN_POS_CENTER);
    gtk_widget_set_app_paintable(window, TRUE);

    GdkScreen *screen = gtk_widget_get_screen(window);
    GdkVisual *visual = gdk_screen_get_rgba_visual(screen);
    if (visual) {
        gtk_widget_set_visual(window, visual);
    }

    g_signal_connect(window, "destroy", G_CALLBACK(gtk_main_quit), NULL);
    g_signal_connect(window, "button-press-event", G_CALLBACK(on_button_press), NULL);

    GtkWidget *outer = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_container_set_border_width(GTK_CONTAINER(outer), 14);
    gtk_container_add(GTK_CONTAINER(window), outer);

    GtkWidget *shell = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_style_context_add_class(gtk_widget_get_style_context(shell), "shell");
    gtk_box_pack_start(GTK_BOX(outer), shell, TRUE, TRUE, 0);

    /* Header: Emblem + Title "Vault Toss" */
    GtkWidget *header = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 15);
    gtk_box_pack_start(GTK_BOX(shell), header, FALSE, FALSE, 0);

    GtkWidget *emblem_box = gtk_event_box_new();
    gtk_widget_set_size_request(emblem_box, 44, 44);
    gtk_style_context_add_class(gtk_widget_get_style_context(emblem_box), "emblem-box");
    gtk_box_pack_start(GTK_BOX(header), emblem_box, FALSE, FALSE, 0);

    GtkWidget *emblem = gtk_drawing_area_new();
    gtk_widget_set_size_request(emblem, 44, 44);
    g_signal_connect(emblem, "draw", G_CALLBACK(on_draw_emblem), NULL);
    gtk_container_add(GTK_CONTAINER(emblem_box), emblem);

    GtkWidget *title_col = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
    gtk_widget_set_valign(title_col, GTK_ALIGN_CENTER);
    gtk_box_pack_start(GTK_BOX(header), title_col, TRUE, TRUE, 0);

    GtkWidget *title_label = gtk_label_new("Vault Toss");
    gtk_widget_set_halign(title_label, GTK_ALIGN_START);
    gtk_style_context_add_class(gtk_widget_get_style_context(title_label), "title-label");
    gtk_box_pack_start(GTK_BOX(title_col), title_label, FALSE, FALSE, 0);

    GtkWidget *location_label = gtk_label_new("/opt/Vault Toss");
    gtk_widget_set_halign(location_label, GTK_ALIGN_START);
    gtk_style_context_add_class(gtk_widget_get_style_context(location_label), "location-label");
    gtk_box_pack_start(GTK_BOX(title_col), location_label, FALSE, FALSE, 0);

    /* Spacer */
    GtkWidget *spacer = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_box_pack_start(GTK_BOX(shell), spacer, TRUE, TRUE, 0);

    /* Status row (NEVER displays filenames) */
    GtkWidget *status_row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
    gtk_widget_set_margin_bottom(status_row, 10);
    gtk_box_pack_start(GTK_BOX(shell), status_row, FALSE, FALSE, 0);

    state.status_label = gtk_label_new(
        state.is_uninstall ? "Uninstalling Vault Toss..." : "Installing files..."
    );
    gtk_widget_set_halign(state.status_label, GTK_ALIGN_START);
    gtk_style_context_add_class(gtk_widget_get_style_context(state.status_label), "status-label");
    gtk_box_pack_start(GTK_BOX(status_row), state.status_label, TRUE, TRUE, 0);

    state.percent_label = gtk_label_new("0%");
    gtk_widget_set_halign(state.percent_label, GTK_ALIGN_END);
    gtk_style_context_add_class(gtk_widget_get_style_context(state.percent_label), "percent-label");
    gtk_box_pack_start(GTK_BOX(status_row), state.percent_label, FALSE, FALSE, 0);

    /* Gradient yellow progress line */
    state.progress_bar = gtk_progress_bar_new();
    gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(state.progress_bar), 0.0);
    gtk_progress_bar_set_show_text(GTK_PROGRESS_BAR(state.progress_bar), FALSE);
    gtk_progress_bar_set_pulse_step(GTK_PROGRESS_BAR(state.progress_bar), 0.14);
    gtk_box_pack_start(GTK_BOX(shell), state.progress_bar, FALSE, FALSE, 0);

    /* Finish / Close action row (shown after completion) */
    state.action_row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 12);
    gtk_widget_set_margin_top(state.action_row, 20);
    gtk_widget_set_no_show_all(state.action_row, TRUE);
    gtk_box_pack_start(GTK_BOX(shell), state.action_row, FALSE, FALSE, 0);

    state.footer_label = gtk_label_new("");
    gtk_widget_set_halign(state.footer_label, GTK_ALIGN_START);
    gtk_style_context_add_class(gtk_widget_get_style_context(state.footer_label), "footer-label");
    gtk_box_pack_start(GTK_BOX(state.action_row), state.footer_label, TRUE, TRUE, 0);

    state.finish_button = gtk_button_new_with_label("Finish");
    gtk_style_context_add_class(gtk_widget_get_style_context(state.finish_button), "finish-btn");
    g_signal_connect(state.finish_button, "clicked", G_CALLBACK(on_finish_clicked), &state);
    gtk_box_pack_start(GTK_BOX(state.action_row), state.finish_button, FALSE, FALSE, 0);

    gtk_widget_show_all(window);
    g_idle_add(on_start_idle, &state);
    gtk_main();

    g_free(state.resource_dir);
    return state.failed ? 1 : 0;
}
