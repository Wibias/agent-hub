#include "ufbx.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>

int main(int argc, char **argv) {
    if (argc != 2) {
        std::fprintf(stderr, "Usage: fbx-reference trusted-local.fbx\n");
        return 1;
    }
    ufbx_load_opts options = {};
    options.load_external_files = false;
    options.target_axes = ufbx_axes_right_handed_y_up;
    options.target_unit_meters = 1;
    ufbx_error error = {};
    auto scene = ufbx_load_file(argv[1], &options, &error);
    if (!scene || scene->anim_stacks.count != 1) {
        std::fprintf(stderr, "Require a readable FBX with one animation stack\n");
        return 1;
    }
    auto stack = scene->anim_stacks.data[0];
    double span = stack->time_end - stack->time_begin;
    if (!(span > 0) || !std::isfinite(span)) return 1;
    auto first = ufbx_evaluate_scene(scene, stack->anim, stack->time_begin, nullptr, &error);
    if (!first) return 1;
    std::puts("t,kind,name,value");
    for (int i=0; i<=24; ++i) {
        double t = span * i / 24;
        auto frame = ufbx_evaluate_scene(scene, stack->anim, stack->time_begin+t, nullptr, &error);
        if (!frame) return 1;
        for (auto node : frame->nodes) {
            if (!node->bone) continue;
            auto origin = first->nodes.data[node->typed_id];
            auto a = origin->local_transform.rotation, b = node->local_transform.rotation;
            double dot = a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w;
            auto x = origin->local_transform.translation, y = node->local_transform.translation;
            double scale = frame->settings.unit_meters;
            double travel = scale * std::hypot(x.x-y.x, x.y-y.y, x.z-y.z);
            std::string name(node->name.data, node->name.length);
            if (name.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.:- ") != std::string::npos) return 1;
            std::printf("%.12g,angle,%s,%.12g\n", t,name.c_str(),2*std::acos(std::min(std::abs(dot),1.0)));
            std::printf("%.12g,travel,%s,%.12g\n", t,name.c_str(),travel);
        }
        for (auto channel : frame->blend_channels) {
            std::string name(channel->name.data, channel->name.length);
            if (name.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.:- ") != std::string::npos) return 1;
            std::printf("%.12g,morph,%s,%.12g\n",t,name.c_str(),channel->weight);
        }
        ufbx_free_scene(frame);
    }
    ufbx_free_scene(first);
    ufbx_free_scene(scene);
}
